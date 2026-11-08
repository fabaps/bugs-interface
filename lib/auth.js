import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getCurrentAccess() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw new Error(`No se pudo verificar la sesión: ${userError.message}`);
  }
  if (!user) return null;

  const { data: access, error: accessError } =
    await supabase.rpc("mi_acceso");
  if (accessError) {
    throw new Error(`No se pudieron verificar los permisos: ${accessError.message}`);
  }

  return access ? { ...access, userId: user.id } : null;
}

export async function requireProjectAccess(projectId) {
  const access = await getCurrentAccess();
  if (!access) redirect("/login");

  if (
    access.rol !== "admin" &&
    !(access.rol === "cliente" && access.proyecto === projectId)
  ) {
    redirect("/sin-acceso");
  }

  return access;
}

export async function requireAdmin() {
  const access = await getCurrentAccess();
  if (!access) redirect("/login");
  if (access.rol !== "admin") redirect("/sin-acceso");
  return access;
}

export function getDefaultRoute(access) {
  if (access?.rol === "admin") return "/panel";
  if (access?.rol === "cliente" && access.proyecto) {
    return `/${access.proyecto}`;
  }
  return "/sin-acceso";
}
