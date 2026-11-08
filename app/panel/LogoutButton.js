"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ToastNotification from "@/app/components/ToastNotification";

export default function LogoutButton() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [cerrando, setCerrando] = useState(false);

  async function salir() {
    if (cerrando) return;
    setError("");
    setCerrando(true);

    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setError("No se pudo cerrar sesión. Intenta de nuevo.");
        setCerrando(false);
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError("No se pudo cerrar sesión. Intenta de nuevo.");
      setCerrando(false);
    }
  }

  return (
    <>
      <ToastNotification
        message={
          cerrando ? "Cerrando sesión..." : error
        }
        type={cerrando ? "loading" : "error"}
        onClose={() => setError("")}
      />
      <button
        className="btn ghost"
        style={{ width: "auto", padding: "8px 16px" }}
        onClick={salir}
        disabled={cerrando}
      >
        {cerrando ? "Cerrando..." : "Salir"}
      </button>
    </>
  );
}
