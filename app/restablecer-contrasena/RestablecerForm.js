"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function RestablecerForm({ esInvitacion, errorEnlace }) {
  const router = useRouter();
  const [verificando, setVerificando] = useState(true);
  const [enlaceValido, setEnlaceValido] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [actualizada, setActualizada] = useState(false);

  useEffect(() => {
    let active = true;

    async function verificarSesion() {
      if (errorEnlace) {
        if (active) {
          setEnlaceValido(false);
          setVerificando(false);
        }
        return;
      }
      try {
        const supabase = createClient();
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (active) setEnlaceValido(Boolean(user) && !userError);
      } catch {
        if (active) setEnlaceValido(false);
      } finally {
        if (active) setVerificando(false);
      }
    }

    verificarSesion();
    return () => {
      active = false;
    };
  }, [errorEnlace]);

  async function guardarContrasena(event) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmacion) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setEnviando(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(
          "No se pudo actualizar la contraseña. Solicita un enlace nuevo e intenta otra vez."
        );
        return;
      }

      setActualizada(true);
      router.replace("/");
      router.refresh();
    } catch {
      setError("No pudimos conectar con el servicio. Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-form-panel">
        <Link className="login-brand" href="/login">
          <Image
            src="/rebelcoderz-mark.png"
            alt=""
            width={30}
            height={30}
            priority
          />
          <span>RebelCoderz</span>
        </Link>

        <div className="login-content">
          <div className="login-heading">
            <p className="login-eyebrow">
              {esInvitacion ? "BIENVENIDO AL PORTAL" : "SEGURIDAD DE LA CUENTA"}
            </p>
            <h1>
              {actualizada
                ? esInvitacion ? "Contraseña creada" : "Contraseña actualizada"
                : esInvitacion ? "Crea tu contraseña" : "Crea una contraseña nueva"}
            </h1>
            <p>
              {actualizada
                ? "Listo. Te estamos llevando a tus proyectos."
                : esInvitacion
                  ? "Te invitaron al portal de reportes de RebelCoderz. Elige una contraseña de al menos 8 caracteres para entrar."
                  : "Elige una contraseña segura de al menos 8 caracteres."}
            </p>
          </div>

          {verificando ? (
            <p className="login-recovery-status" role="status">
              <span className="login-spinner" aria-hidden="true" />
              Verificando el enlace seguro...
            </p>
          ) : !enlaceValido ? (
            <div className="login-result" role="alert">
              <h2>
                {esInvitacion
                  ? "La invitación no es válida o venció"
                  : "El enlace no es válido o venció"}
              </h2>
              <p>
                {esInvitacion
                  ? "Pide que te reenvíen la invitación, o solicita aquí un enlace para crear tu contraseña."
                  : "Solicita un enlace nuevo para restablecer tu contraseña."}
              </p>
              <Link className="login-submit login-submit-link" href="/olvide-contrasena">
                Solicitar otro enlace
              </Link>
            </div>
          ) : actualizada ? (
            <Link className="login-submit login-submit-link" href="/">
              Continuar
            </Link>
          ) : (
            <form className="login-form" onSubmit={guardarContrasena}>
              <div className="login-field">
                <label htmlFor="new-password">Nueva contraseña</label>
                <input
                  id="new-password"
                  type={mostrarPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  disabled={enviando}
                />
              </div>
              <div className="login-field">
                <label htmlFor="confirm-password">Confirma la contraseña</label>
                <div className="login-password-wrap">
                  <input
                    id="confirm-password"
                    type={mostrarPassword ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmacion}
                    onChange={(event) => setConfirmacion(event.target.value)}
                    placeholder="Escribe de nuevo tu contraseña"
                    disabled={enviando}
                  />
                  <button
                    className="login-password-toggle"
                    type="button"
                    onClick={() => setMostrarPassword((visible) => !visible)}
                    aria-label={mostrarPassword ? "Ocultar contraseñas" : "Mostrar contraseñas"}
                    aria-pressed={mostrarPassword}
                    disabled={enviando}
                  >
                    {mostrarPassword ? "Ocultar" : "Ver"}
                  </button>
                </div>
              </div>

              {error && <p className="login-error" role="alert">{error}</p>}

              <button className="login-submit" type="submit" disabled={enviando}>
                {enviando && <span className="login-spinner" aria-hidden="true" />}
                {enviando
                  ? "Guardando..."
                  : esInvitacion ? "Crear contraseña" : "Guardar nueva contraseña"}
              </button>
            </form>
          )}
        </div>

        <p className="login-legal">Acceso privado para clientes y equipo</p>
      </section>

      <aside className="login-showcase" aria-label="Recuperación segura de cuenta">
        <div className="login-showcase-content">
          <div className="login-quote-mark">“</div>
          <blockquote>
            Protege tu cuenta con una contraseña segura y única.
          </blockquote>
          <div className="login-quote-byline">
            <span className="login-avatar">R</span>
            <span>
              <strong>RebelCoderz</strong>
              <small>Portal de reportes</small>
            </span>
          </div>
        </div>
        <div className="login-showcase-footer">
          <span>REBELCODERZ</span>
          <span>REPORTES · SOPORTE · PROYECTOS</span>
        </div>
      </aside>
    </main>
  );
}
