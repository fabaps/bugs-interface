"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setError("");
    setEnviando(true);

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError("Correo o contraseña incorrectos.");
        return;
      }

      const { data: access, error: accessError } =
        await supabase.rpc("mi_acceso");
      if (accessError) {
        await supabase.auth.signOut();
        setError("No se pudieron verificar tus permisos. Intenta de nuevo.");
        return;
      }

      if (!access) {
        router.replace("/sin-acceso");
        router.refresh();
        return;
      }

      const requestedPath = new URLSearchParams(window.location.search).get("next");
      const candidate = requestedPath
        ? new URL(requestedPath, window.location.origin)
        : null;
      const defaultDestination =
        access.rol === "admin" ? "/panel" : `/${access.proyecto}`;
      const destination =
        candidate?.origin === window.location.origin &&
        candidate.pathname !== "/login"
          ? `${candidate.pathname}${candidate.search}${candidate.hash}`
          : defaultDestination;

      router.replace(destination);
      router.refresh();
    } catch {
      setError("No se pudo conectar. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-form-panel">
        <div className="login-brand">
          <Image
            src="/rebelcoderz-mark.png"
            alt=""
            width={30}
            height={30}
            priority
          />
          <span>RebelCoderz</span>
        </div>

        <div className="login-content">
          <div className="login-heading">
            <p className="login-eyebrow">PORTAL DE CLIENTES</p>
            <h1>Reportes y Cronogramas</h1>
            <p>Inicia sesión para continuar a tus reportes.</p>
          </div>

          <form className="login-form" onSubmit={entrar}>
            <div className="login-field">
              <label htmlFor="login-email">Correo electrónico</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@empresa.com"
                disabled={enviando}
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Contraseña</label>
              <div className="login-password-wrap">
                <input
                  id="login-password"
                  type={mostrarPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tu contraseña"
                  disabled={enviando}
                />
                <button
                  className="login-password-toggle"
                  type="button"
                  onClick={() => setMostrarPassword((visible) => !visible)}
                  aria-label={
                    mostrarPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  aria-pressed={mostrarPassword}
                  disabled={enviando}
                >
                  {mostrarPassword ? "Ocultar" : "Ver"}
                </button>
              </div>
            </div>

            <p className="login-forgot-link">
              <Link href="/olvide-contrasena">¿Olvidaste tu contraseña?</Link>
            </p>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button className="login-submit" type="submit" disabled={enviando}>
              {enviando && <span className="login-spinner" aria-hidden="true" />}
              {enviando ? "Iniciando sesión..." : "Iniciar sesión"}
            </button>
          </form>

          <p className="login-help">
            ¿Necesitas una cuenta? Contacta al equipo de RebelCoderz.
          </p>
        </div>

        <p className="login-legal">Acceso privado para clientes y equipo</p>
      </section>

      <aside
        className="login-showcase login-showcase-login"
        aria-label="Oficina de RebelCoderz"
      >
        {enviando && (
          <div className="login-toast" role="status" aria-live="polite">
            <span className="login-spinner" aria-hidden="true" />
            <span>Verificando tu cuenta...</span>
          </div>
        )}
        <div className="login-showcase-footer">
          <span>REBELCODERZ</span>
          <span>REPORTES · SOPORTE · PROYECTOS</span>
        </div>
      </aside>
    </main>
  );
}
