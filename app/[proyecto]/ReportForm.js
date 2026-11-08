"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const TIPO_OPTS = [
  { id: "mejora", emoji: "✨", label: "Mejora" },
  { id: "recomendacion", emoji: "💡", label: "Cambio Personalizado" },
];

const MAX_ARCHIVO_MB = 20;

export default function ReportForm({ proyecto }) {
  const [tipo, setTipo] = useState("mejora");
  const [titulo, setTitulo] = useState("");
  const [desc, setDesc] = useState("");
  const [prioridad, setPrioridad] = useState("2");
  const [archivo, setArchivo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [avisoNotificacion, setAvisoNotificacion] = useState("");

  function resetForm() {
    setTipo("mejora");
    setTitulo("");
    setDesc("");
    setPrioridad("2");
    setArchivo(null);
    setError("");
    setEnviado(false);
    setAvisoNotificacion("");
  }

  function elegirArchivo(e) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setArchivo(null);
      return;
    }
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("El archivo debe ser una foto o un video.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_ARCHIVO_MB * 1024 * 1024) {
      setError(`El archivo no puede pesar más de ${MAX_ARCHIVO_MB}MB.`);
      e.target.value = "";
      return;
    }
    setError("");
    setArchivo(file);
  }

  async function enviarReporte(e) {
    e.preventDefault();
    setError("");

    if (!tipo) {
      setError("Elige el tipo de reporte.");
      return;
    }
    if (!titulo.trim()) {
      setError("Escribe un título para el reporte.");
      return;
    }
    if (!desc.trim()) {
      setError("Por favor escribe la descripción del reporte.");
      return;
    }

    const reporte = {
      tipo,
      prioridad: Number(prioridad),
      titulo: titulo.trim(),
      descripcion: desc.trim(),
    };

    setEnviando(true);
    const supabase = createClient();
    try {
      if (archivo) {
        const ext =
          archivo.name
            .split(".")
            .pop()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
            .slice(0, 20) || "bin";
        const ruta = `${proyecto.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("reportes-archivos")
          .upload(ruta, archivo, { contentType: archivo.type });

        if (uploadError) {
          throw new Error("No pudimos subir el archivo. Intenta de nuevo.");
        }

        reporte.archivo_url = ruta;
        reporte.archivo_tipo = archivo.type.startsWith("video/") ? "video" : "imagen";
      }

      const response = await fetch("/api/reportes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proyecto: proyecto.id, ...reporte }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "No pudimos enviar tu reporte. Intenta de nuevo en un momento."
        );
      }

      setAvisoNotificacion(result.notificationWarning || "");
      setEnviado(true);
    } catch (submitError) {
      setError(
        submitError.message ||
          "No pudimos enviar tu reporte. Intenta de nuevo en un momento."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="wrap app-page-content app-page-content-form">
      {!enviado ? (
        <>
          <div className="app-page-heading">
            <p className="app-page-eyebrow">NUEVO REPORTE</p>
          <h1>¿Encontraste algo en {proyecto.nombre}?</h1>
          <p className="lead">
            Sugiere una mejora o solicita un cambio personalizado.
          </p>
          </div>

          <form className="card" onSubmit={enviarReporte}>
            <div className="field">
              <label>¿Qué tipo de reporte es?</label>
              <div
                className="type-grid"
                style={{ gridTemplateColumns: `repeat(${TIPO_OPTS.length}, 1fr)` }}
              >
                {TIPO_OPTS.map((o) => (
                  <div
                    key={o.id}
                    className={`type-opt${tipo === o.id ? " sel" : ""}`}
                    onClick={() => setTipo(o.id)}
                  >
                    <div className="e">{o.emoji}</div>
                    <div className="t">{o.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {tipo && (
              <>
                <div className="field">
                  <label htmlFor="report-title">Título</label>
                  <input
                    id="report-title"
                    type="text"
                    placeholder="Ej. Ordenar productos por precio"
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    maxLength={180}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="report-description">Descripción</label>
                  <textarea
                    id="report-description"
                    placeholder="Describe con detalle lo que necesitas..."
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            {tipo && (
              <div className="field">
                <label>
                  Foto o video <span className="hint">(opcional, máx. {MAX_ARCHIVO_MB}MB)</span>
                </label>
                <input type="file" accept="image/*,video/*" onChange={elegirArchivo} />
                {archivo && (
                  <p className="hint" style={{ marginTop: "6px" }}>
                    {archivo.name} ({(archivo.size / 1024 / 1024).toFixed(1)}MB)
                  </p>
                )}
              </div>
            )}

            <div className="field">
              <label>
                Nivel de prioridad <span className="hint">(1 = más urgente)</span>
              </label>
              <select
                className="f"
                value={prioridad}
                onChange={(e) => setPrioridad(e.target.value)}
              >
                <option value="1">1 — Alta</option>
                <option value="2">2 — Media</option>
                <option value="3">3 — Baja</option>
              </select>
            </div>

            {error && <p className="errormsg">{error}</p>}

            <button className="btn" type="submit" disabled={enviando}>
              {enviando ? "Enviando..." : "Enviar reporte"}
            </button>
          </form>
        </>
      ) : (
        <div className="card">
          <div className="success">
            <div className="big">🎉</div>
            <h2>¡Gracias, lo recibimos!</h2>
            <p>Nuestro equipo ya puede verlo.</p>
            {avisoNotificacion && (
              <p className="hint" role="status">{avisoNotificacion}</p>
            )}
            <button className="btn ghost" onClick={resetForm}>
              Enviar otro reporte
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
