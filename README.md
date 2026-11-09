This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Configurar acceso de clientes y equipo

Todos los usuarios necesitan iniciar sesión. No habilites el registro público:
crea o invita las cuentas desde **Supabase → Authentication → Users**.
Las cookies de sesión de la aplicación persisten hasta 14 días. Para que
Supabase también cierre una sesión activa al cumplirse ese plazo, configura el
límite de duración de sesión en **Authentication → Sessions** a 14 días.
Las páginas y los enlaces internos requieren sesión; solo se dejan públicos los
flujos de recuperación y confirmación de cuenta.

1. En Supabase, abre **SQL Editor**, crea una consulta y ejecuta
   [`supabase/schema.sql`](./supabase/schema.sql). Esto crea los permisos,
   aplica las políticas por proyecto y convierte los adjuntos en privados.
2. En **Authentication → Users**, crea o invita a cada usuario y copia su UUID.
3. En **SQL Editor**, asigna el rol y, para clientes, el proyecto. El UUID debe
   ser el de la cuenta que creaste en el paso anterior.

Para un miembro del equipo (acceso a todos los proyectos y al panel):

```sql
insert into public.accesos (usuario_id, rol, proyecto)
values ('UUID_DEL_USUARIO', 'admin', null)
on conflict (usuario_id) do update
set rol = excluded.rol, proyecto = excluded.proyecto;
```

Para un cliente (cambia `mystylecases` por su proyecto):

```sql
insert into public.accesos (usuario_id, rol, proyecto)
values ('UUID_DEL_USUARIO', 'cliente', 'mystylecases')
on conflict (usuario_id) do update
set rol = excluded.rol, proyecto = excluded.proyecto;
```

Proyectos válidos: `mystylecases`, `liga-cancer`, `tennis`, `crm`,
`campus-adep`, `mm` y `del-atlantico`. Asigna el rol `admin` a las cuentas
actuales del equipo antes de desplegar; las cuentas sin permisos asignados
verán una página de acceso pendiente. Los clientes solo pueden enviar y
consultar reportes de su proyecto; el equipo conserva el panel completo.

## Recuperación de contraseña con Resend

La aplicación genera el enlace de un solo uso con Supabase Auth desde el
servidor y envía el correo directamente mediante la plantilla publicada de
Resend (`password-reset`). La clave de servicio de Supabase y la API key de
Resend son secretos del servidor; nunca deben usar el prefijo `NEXT_PUBLIC_`.

Configura estas variables en `.env.local` para desarrollo y en los secretos
del hosting para producción:

```env
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
RESEND_TEMPLATE_ID=password-reset
RESEND_FROM_EMAIL="RebelCoderz <dev@rebelcoderz.online>"
MYSTYLECASES_REPORT_NOTIFICATION_EMAIL=recinosjuanpablo@mystylecases.com
REPORT_NOTIFICATION_EMAIL_LIGA_CANCER=nicolefallacoaching@gmail.com
APP_URL=https://reportes.rebelcoderz.online
```

`NEXT_PUBLIC_SUPABASE_URL` también debe estar configurada. En producción,
`APP_URL` debe ser el origen HTTPS exacto de la aplicación. Para desarrollo,
puedes usar `APP_URL=http://localhost:3000`.

En Resend, publica la plantilla con alias `password-reset` y define la variable
de texto `RESET_URL`. Usa `{{{RESET_URL}}}` como destino del botón y enlace de
recuperación; no uses `{{ .ConfirmationURL }}`, que solo existe en las
plantillas de Supabase. Configura como remitente una dirección verificada en
Resend, en este caso `dev@rebelcoderz.online`.

En Supabase, abre **Authentication → URL Configuration** y agrega a **Redirect
URLs** `http://localhost:3000/auth/confirm` para desarrollo y
`https://reportes.rebelcoderz.online/auth/confirm` para producción. No hace
falta activar SMTP de Resend en Supabase para este flujo. Después de guardar
las variables, reinicia la aplicación y prueba **¿Olvidaste tu contraseña?**.

Los reportes nuevos guardan automáticamente el ID de la cuenta autenticada que
los creó. Para aplicar ese cambio a una base de datos existente, vuelve a
ejecutar `supabase/schema.sql` en Supabase SQL Editor. Los reportes anteriores
con usuario vinculado se completan con el correo de su cuenta; reportes antiguos
sin usuario vinculado no pueden asociarse retroactivamente. El correo aparece
en los detalles del reporte y se incluye como variable `REPORTER_EMAIL` en la
plantilla de notificaciones. Cuando el equipo actualiza un reporte, la app
notifica al correo de la cuenta que lo creó y, si es de MyStyleCases, también a
`recinosjuanpablo@mystylecases.com`. Los cambios que haga el cliente en esos
tickets también se notifican a esa dirección. Los tickets de Liga Contra el
Cáncer notifican a `nicolefallacoaching@gmail.com` al crearse o actualizarse,
ya sea por el cliente o por el equipo. Las direcciones se pueden cambiar con
`MYSTYLECASES_REPORT_NOTIFICATION_EMAIL` y
`REPORT_NOTIFICATION_EMAIL_LIGA_CANCER`, respectivamente. Para las
notificaciones de cambios, publica otra
plantilla en Resend con alias `report-update` (o configura
`RESEND_REPORT_TEMPLATE_ID`) y define
las variables de texto `PROJECT_NAME`, `REPORTER_EMAIL`, `REPORT_TITLE`, `REPORT_TYPE`,
`CHANGE_SUMMARY`, `PRIORITY`, `STATUS`, `CREATED_AT`, `DELIVERY_DATE`,
`DESCRIPTION`, `REPORT_ATTACHMENT_HTML` y `REPORT_URL`. Inserta
`{{{REPORT_ATTACHMENT_HTML}}}` en el cuerpo de la plantilla para que se muestre
la imagen adjunta o un enlace al video. El enlace al archivo privado expira
después de siete días.

Si al cambiar el estado aparece un aviso de que no se envió el correo, el cambio
ya quedó guardado. Revisa los logs del hosting para ver el estado y el motivo
devuelto por Resend; confirma también que `RESEND_API_KEY`,
`RESEND_FROM_EMAIL` y `RESEND_REPORT_TEMPLATE_ID` estén configuradas en
producción y que el remitente esté verificado en Resend. Si la solicitud fue
aceptada pero el mensaje no llega, revisa su evento en Resend: una respuesta
aceptada no confirma la entrega final.

Al crear un reporte, la app también envía un correo al cliente que lo publicó,
a todas las cuentas con rol `admin` y al contacto designado para ese proyecto:
`MYSTYLECASES_REPORT_NOTIFICATION_EMAIL` para MyStyleCases o
`REPORT_NOTIFICATION_EMAIL_LIGA_CANCER` para Liga Contra el Cáncer. Publica una
plantilla de Resend con alias
`report-created` (o configura `RESEND_REPORT_CREATED_TEMPLATE_ID`) y usa las
mismas variables de detalles que `report-update`: `PROJECT_NAME`,
`REPORTER_EMAIL`, `REPORT_TITLE`, `REPORT_TYPE`, `CHANGE_SUMMARY`, `PRIORITY`,
`STATUS`, `CREATED_AT`, `DELIVERY_DATE`, `DESCRIPTION`,
`REPORT_ATTACHMENT_HTML` y `REPORT_URL`. Usa `{{{REPORT_ATTACHMENT_HTML}}}`
para renderizar el adjunto. Si falla el envío del correo, el reporte se guarda
de todos modos y el cliente verá un aviso.

El formulario solo ofrece `Mejora` y `Cambio Personalizado`; ambos requieren
título y descripción, y permiten adjuntar imagen o video. El reporte incluye
la prioridad elegida por el usuario y la fecha aproximada que establece el
admin. La base conserva los registros históricos de tipo `bug`, pero su
política RLS impide crear nuevos.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
