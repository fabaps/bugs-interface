import { getCurrentAccess } from "@/lib/auth";
import { cargarPaginaDashboard, parseDashboardCursor } from "@/lib/reportes-dashboard";
import { getProyecto } from "@/lib/proyectos";
import { createClient } from "@/lib/supabase/server";

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request, { params }) {
  const { proyecto: proyectoId } = await params;
  const proyecto = getProyecto(proyectoId);
  if (!proyecto) return jsonResponse({ error: "Proyecto no encontrado." }, 404);

  const access = await getCurrentAccess();
  if (!access) return jsonResponse({ error: "Inicia sesión para continuar." }, 401);
  if (
    access.rol !== "admin" &&
    !(access.rol === "cliente" && access.proyecto === proyecto.id)
  ) {
    return jsonResponse({ error: "No tienes acceso a este proyecto." }, 403);
  }

  const { cursor, invalid } = parseDashboardCursor(
    new URL(request.url).searchParams.get("cursor")
  );
  if (invalid) {
    return jsonResponse({ error: "Cursor de paginación inválido." }, 400);
  }

  try {
    const supabase = await createClient();
    const pagina = await cargarPaginaDashboard(supabase, proyecto.id, cursor);
    return jsonResponse(pagina);
  } catch (error) {
    console.error("No se pudo cargar la siguiente página del dashboard.", error);
    return jsonResponse({ error: "No se pudieron cargar más reportes." }, 500);
  }
}
