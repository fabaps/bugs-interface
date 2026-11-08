-- Pega y ejecuta todo este archivo en Supabase: Project > SQL Editor > New query > Run

create table if not exists public.reportes (
  id uuid primary key default gen_random_uuid(),
  proyecto text not null check (proyecto in ('mystylecases', 'liga-cancer', 'tennis', 'crm', 'campus-adep', 'mm', 'del-atlantico')),
  tipo text not null check (tipo in ('bug', 'mejora', 'recomendacion')),
  prioridad smallint not null default 2 check (prioridad in (1, 2, 3)),
  nombre text not null default 'Anónimo',
  reportado_por uuid references auth.users (id) on delete set null,
  reportado_email text,
  estado text not null default 'nuevo' check (estado in ('nuevo', 'revision', 'resuelto')),
  que_hacia text,
  que_esperaba text,
  que_paso text,
  titulo text,
  descripcion text,
  fecha_entrega date,
  archivo_url text,
  archivo_tipo text check (archivo_tipo in ('imagen', 'video')),
  created_at timestamptz not null default now(),
  constraint contenido_valido check (
    (tipo = 'bug' and que_paso is not null and length(trim(que_paso)) > 0)
    or (tipo <> 'bug' and descripcion is not null and length(trim(descripcion)) > 0)
  )
);

alter table public.reportes
  add column if not exists reportado_por uuid references auth.users (id) on delete set null;
alter table public.reportes
  add column if not exists reportado_email text;
alter table public.reportes
  alter column reportado_por set default auth.uid();

update public.reportes as reporte
set reportado_email = auth_user.email
from auth.users as auth_user
where reporte.reportado_por = auth_user.id
  and reporte.reportado_email is null;

create or replace function public.establecer_reportante_reporte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reportado_por := (select auth.uid());
  new.reportado_email := (select auth.jwt() ->> 'email');
  return new;
end
$$;

drop trigger if exists establecer_reportante_reporte on public.reportes;
create trigger establecer_reportante_reporte
  before insert on public.reportes
  for each row execute function public.establecer_reportante_reporte();

alter table public.reportes enable row level security;

create table if not exists public.accesos (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  rol text not null check (rol in ('admin', 'cliente')),
  proyecto text check (
    proyecto is null or proyecto in (
      'mystylecases',
      'liga-cancer',
      'tennis',
      'crm',
      'campus-adep',
      'mm',
      'del-atlantico'
    )
  ),
  constraint acceso_proyecto_por_rol check (
    (rol = 'admin' and proyecto is null)
    or (rol = 'cliente' and proyecto is not null)
  )
);

alter table public.accesos enable row level security;
revoke all on public.accesos from anon, authenticated;

create or replace function public.mi_acceso()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('rol', a.rol, 'proyecto', a.proyecto)
  from public.accesos a
  where a.usuario_id = (select auth.uid())
$$;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.accesos a
    where a.usuario_id = (select auth.uid()) and a.rol = 'admin'
  )
$$;

create or replace function public.puede_acceder_proyecto(proyecto_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.es_admin() or exists (
    select 1
    from public.accesos a
    where a.usuario_id = (select auth.uid())
      and a.rol = 'cliente'
      and a.proyecto = proyecto_id
  )
$$;

revoke execute on function public.mi_acceso() from public, anon;
revoke execute on function public.es_admin() from public, anon;
revoke execute on function public.puede_acceder_proyecto(text) from public, anon;
grant execute on function public.mi_acceso() to authenticated;
grant execute on function public.es_admin() to authenticated;
grant execute on function public.puede_acceder_proyecto(text) to authenticated;

revoke all on public.reportes from anon, authenticated;
grant select, insert, delete on public.reportes to authenticated;
grant update (estado, fecha_entrega, titulo, descripcion, prioridad) on public.reportes to authenticated;

do $$
declare
  policy_name text;
begin
  for policy_name in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'reportes'
  loop
    execute format('drop policy %I on public.reportes', policy_name);
  end loop;
end
$$;

create policy "usuarios_pueden_insertar_en_su_proyecto"
  on public.reportes
  for insert
  to authenticated
  with check (
    public.puede_acceder_proyecto(proyecto)
    and tipo in ('mejora', 'recomendacion')
    and titulo is not null
    and length(trim(titulo)) > 0
    and descripcion is not null
    and length(trim(descripcion)) > 0
    and reportado_por = (select auth.uid())
  );

create policy "usuarios_pueden_leer_su_proyecto"
  on public.reportes
  for select
  to authenticated
  using (public.puede_acceder_proyecto(proyecto));

create policy "equipo_puede_actualizar_reportes"
  on public.reportes
  for update
  to authenticated
  using (
    public.es_admin()
    or (
      reportado_por = (select auth.uid())
      and public.puede_acceder_proyecto(proyecto)
    )
  )
  with check (
    public.es_admin()
    or (
      reportado_por = (select auth.uid())
      and public.puede_acceder_proyecto(proyecto)
    )
  );

create or replace function public.proteger_edicion_reporte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.es_admin()
    and (
      new.estado is distinct from old.estado
      or new.fecha_entrega is distinct from old.fecha_entrega
    )
  then
    raise exception 'Los clientes solo pueden editar título, descripción y prioridad.';
  end if;

  return new;
end
$$;

drop trigger if exists proteger_edicion_reporte on public.reportes;
create trigger proteger_edicion_reporte
  before update on public.reportes
  for each row execute function public.proteger_edicion_reporte();

create policy "equipo_puede_borrar_reportes"
  on public.reportes
  for delete
  to authenticated
  using (public.es_admin());

create index if not exists reportes_proyecto_idx on public.reportes (proyecto);
create index if not exists reportes_dashboard_paginacion_idx
  on public.reportes (proyecto, created_at desc, id desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reportes-archivos', 'reportes-archivos', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do update set public = false;

drop policy if exists "clientes_pueden_subir_archivos" on storage.objects;
drop policy if exists "usuarios_pueden_subir_adjuntos_de_su_proyecto" on storage.objects;
drop policy if exists "usuarios_pueden_ver_adjuntos_de_su_proyecto" on storage.objects;

create policy "usuarios_pueden_subir_adjuntos_de_su_proyecto"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'reportes-archivos'
    and public.puede_acceder_proyecto((storage.foldername(name))[1])
  );

create policy "usuarios_pueden_ver_adjuntos_de_su_proyecto"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'reportes-archivos'
    and public.puede_acceder_proyecto((storage.foldername(name))[1])
  );
