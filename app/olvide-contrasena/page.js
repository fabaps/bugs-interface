"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

export default function OlvideContrasenaPage() {
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");

  async function solicitarEnlace(event) {
    event.preventDefault();
    setError("");
    setEnviando(true);

    try {
      const response = await fetch("/api/auth/solicitar-recuperacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        setError(
          "No pudimos enviar el correo. Verifica la dirección e intenta de nuevo."
        );
        return;
      }

      setEnviado(true);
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
            <p className="login-eyebrow">RECUPERAR ACCESO</p>
            <h1>¿Olvidaste tu contraseña?</h1>
            <p>
              Escribe el correo de tu cuenta y te enviaremos un enlace seguro
              para crear una nueva.
            </p>
          </div>

          {enviado ? (
            <div className="login-result" role="status" aria-live="polite">
              <span className="login-result-icon" aria-hidden="true">✉</span>
              <h2>Revisa tu correo</h2>
              <p>
                Si existe una cuenta con esa dirección, recibirás un enlace
                para cambiar tu contraseña. Revisa también la carpeta de spam.
              </p>
              <Link className="login-submit login-submit-link" href="/login">
                Volver a iniciar sesión
              </Link>
            </div>
          ) : (
            <form className="login-form" onSubmit={solicitarEnlace}>
              <div className="login-field">
                <label htmlFor="recovery-email">Correo electrónico</label>
                <input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="tu@empresa.com"
                  disabled={enviando}
                />
              </div>

              {error && <p className="login-error" role="alert">{error}</p>}

              <button
                className="login-submit"
                type="submit"
                disabled={enviando}
              >
                {enviando && <span className="login-spinner" aria-hidden="true" />}
                {enviando ? "Enviando enlace..." : "Enviar enlace de recuperación"}
              </button>
              <p className="login-back-link">
                <Link href="/login">Volver a iniciar sesión</Link>
              </p>
            </form>
          )}
        </div>

        <p className="login-legal">Acceso privado para clientes y equipo</p>
      </section>

      <aside className="login-showcase" aria-label="Recuperación segura de cuenta">
        <div className="login-showcase-content">
          <div className="login-quote-mark">“</div>
          <blockquote>
            Recupera tu acceso de forma segura y vuelve a tus proyectos.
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
