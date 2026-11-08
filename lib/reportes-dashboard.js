import "server-only";
import { agregarUrlsFirmadas } from "@/lib/reportes";

export const DASHBOARD_PAGE_SIZE = 30;

const COLUMNAS_DASHBOARD =
  "id,proyecto,tipo,prioridad,estado,titulo,descripcion,que_hacia,que_esperaba,que_paso,reportado_por,reportado_email,created_at,fecha_entrega,archivo_url,archivo_tipo";
const CURSOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_DATE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseDashboardCursor(value) {
  if (!value) return { cursor: null, invalid: false };
  if (value.length > 512) return { cursor: null, invalid: true };

  try {
    const cursor = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (
      typeof cursor?.createdAt !== "string" ||
      !CURSOR_DATE.test(cursor.createdAt) ||
      Number.isNaN(Date.parse(cursor.createdAt)) ||
      typeof cursor?.id !== "string" ||
      !CURSOR_ID.test(cursor.id)
    ) {
      return { cursor: null, invalid: true };
    }

    return { cursor, invalid: false };
  } catch {
    return { cursor: null, invalid: true };
  }
}

export async function cargarPaginaDashboard(supabase, proyectoId, cursor = null) {
  let query = supabase
    .from("reportes")
    .select(COLUMNAS_DASHBOARD)
    .eq("proyecto", proyectoId);

  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`
    );
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(DASHBOARD_PAGE_SIZE + 1);

  if (error) {
    throw new Error(`No se pudieron cargar los reportes: ${error.message}`);
  }

  const reportesPagina = (data ?? []).slice(0, DASHBOARD_PAGE_SIZE);
  const hasMore = (data ?? []).length > DASHBOARD_PAGE_SIZE;
  const reportes = await agregarUrlsFirmadas(supabase, reportesPagina);
  const ultimoReporte = reportesPagina.at(-1);
  const nextCursor =
    hasMore && ultimoReporte
      ? Buffer.from(
          JSON.stringify({
            createdAt: ultimoReporte.created_at,
            id: ultimoReporte.id,
          })
        ).toString("base64url")
      : null;

  return { reportes, nextCursor };
}
