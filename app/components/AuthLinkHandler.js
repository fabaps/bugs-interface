"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Las invitaciones y recuperaciones enviadas desde el panel de Supabase
// regresan con la sesión en el fragmento (#access_token=...). El cliente
// del navegador usa PKCE y no lo procesa solo, así que lo hacemos aquí.
export default function AuthLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;

    const params = new URLSearchParams(hash);
    const type = params.get("type");
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const errorCode = params.get("error_code") || params.get("error");
    if (!errorCode && !(accessToken && refreshToken)) return;

    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search
    );

    const destino = type === "recovery"
      ? "/restablecer-contrasena"
      : "/restablecer-contrasena?invitacion=1";

    if (errorCode) {
      const separador = destino.includes("?") ? "&" : "?";
      router.replace(`${destino}${separador}error=link-expirado`);
      return;
    }

    (async () => {
      const supabase = createClient();
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        const separador = destino.includes("?") ? "&" : "?";
        router.replace(`${destino}${separador}error=link-expirado`);
        return;
      }
      if (type === "magiclink") {
        router.replace("/");
      } else {
        router.replace(destino);
      }
      router.refresh();
    })();
  }, [router]);

  return null;
}
