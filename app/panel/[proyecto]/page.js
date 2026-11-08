import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { agregarUrlsFirmadas } from "@/lib/reportes";
import { getProyecto } from "@/lib/proyectos";
import AppSidebar from "../../components/AppSidebar";
import PanelView from "./PanelView";

export async function generateMetadata({ params }) {
  const { proyecto: proyectoId } = await params;
  const proyecto = getProyecto(proyectoId);
  return { title: proyecto ? `Panel — ${proyecto.nombre}` : "Panel" };
}

export default async function PanelProyectoPage({ params }) {
  const { proyecto: proyectoId } = await params;
  const proyecto = getProyecto(proyectoId);
  if (!proyecto) notFound();

  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reportes")
    .select("*")
    .eq("proyecto", proyecto.id)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`No se pudieron cargar los reportes: ${error.message}`);
  }

  const reportes = await agregarUrlsFirmadas(supabase, data ?? []);
  return (
    <AppSidebar mode="admin" active={proyecto.id} project={proyecto}>
      <PanelView proyecto={proyecto} initialReportes={reportes} />
    </AppSidebar>
  );
}
