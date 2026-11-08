import { notFound } from "next/navigation";
import { getProyecto } from "@/lib/proyectos";
import { requireProjectAccess } from "@/lib/auth";
import { cargarPaginaDashboard } from "@/lib/reportes-dashboard";
import { createClient } from "@/lib/supabase/server";
import AppSidebar from "../../components/AppSidebar";
import EstadoView from "./EstadoView";

export async function generateMetadata({ params }) {
  const { proyecto: proyectoId } = await params;
  const proyecto = getProyecto(proyectoId);
  return { title: proyecto ? `Dashboard — ${proyecto.nombre}` : "Dashboard" };
}

export default async function EstadoPage({ params }) {
  const { proyecto: proyectoId } = await params;
  const proyecto = getProyecto(proyectoId);
  if (!proyecto) notFound();

  const access = await requireProjectAccess(proyecto.id);
  const supabase = await createClient();
  const pagina = await cargarPaginaDashboard(supabase, proyecto.id);
  return (
    <AppSidebar mode="client" active="dashboard" project={proyecto}>
      <EstadoView
        proyecto={proyecto}
        currentUserId={access.userId}
        reportes={pagina.reportes}
        initialCursor={pagina.nextCursor}
      />
    </AppSidebar>
  );
}
