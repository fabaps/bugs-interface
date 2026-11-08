"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { tiposDe } from "@/lib/proyectos";
import ToastNotification from "@/app/components/ToastNotification";

const ESTADOS = [
  { id: "nuevo", label: "En revisión", cls: "on-new" },
  { id: "revision", label: "En pruebas", cls: "on-rev" },
  { id: "resuelto", label: "Resuelto", cls: "on-done" },
];

const FILTROS_BASE = [
  { id: "todos", label: "Todos" },
  { id: "bug", label: "Bugs" },
  { id: "mejora", label: "Mejoras" },
  { id: "recomendacion", label: "Cambios Personalizados" },
  { id: "resueltos", label: "Resueltos" },
];

function fmtFecha(iso) {
  return new Date(iso).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// fecha_entrega llega como "YYYY-MM-DD"; se arma con componentes locales
// para que no se corra un día por la zona horaria.
function fmtEntrega(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Cuerpo({ r }) {
  if (r.tipo === "bug") {
    return (
      <>
        {r.que_hacia && (
          <>
            <span className="k">Hacía:</span> {r.que_hacia}
            <br />
          </>
        )}
        {r.que_esperaba && (
          <>
            <span className="k">Esperaba:</span> {r.que_esperaba}
            <br />
          </>
        )}
        {r.que_paso && (
          <>
            <span className="k">Pasó:</span> {r.que_paso}
          </>
        )}
      </>
    );
  }
  return (
    <>
      {r.titulo && (
        <>
          <strong>{r.titulo}</strong>
          <br />
        </>
      )}
      {r.descripcion}
    </>
  );
}

function Adjunto({ r }) {
  if (!r.archivo_url) return null;
  if (r.archivo_tipo === "video") {
    return (
      <video src={r.archivo_url} controls preload="metadata" className="thumb" />
    );
  }
  return (
    <a href={r.archivo_url} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={r.archivo_url} alt="Adjunto del reporte" className="thumb" />
    </a>
  );
}

export default function PanelView({ proyecto, initialReportes }) {
  const TIPOS = tiposDe(proyecto);
  const FILTROS = proyecto.sinBugs
    ? FILTROS_BASE.filter((f) => f.id !== "bug")
    : FILTROS_BASE;

  const [reportes, setReportes] = useState(initialReportes);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [filtro, setFiltro] = useState("todos");
  const [editandoId, setEditandoId] = useState(null);
  const [borrador, setBorrador] = useState(null);
  const [guardandoId, setGuardandoId] = useState(null);

  async function actualizarReporte(id, cambios, mensajeError) {
    const anterior = reportes;
    setError("");
    setAviso("");
    setToast({ message: "Guardando cambios...", type: "loading" });
    setReportes((rs) =>
      rs.map((r) => (r.id === id ? { ...r, ...cambios } : r))
    );

    try {
      const response = await fetch("/api/panel/reportes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...cambios }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || mensajeError);
      }

      if (!result.notificationSent && result.notificationWarning) {
        setAviso(result.notificationWarning);
        setToast({ message: result.notificationWarning, type: "warning" });
      } else {
        setToast({ message: "Cambios guardados correctamente.", type: "success" });
      }
      return true;
    } catch (requestError) {
      setError(requestError.message || mensajeError);
      setToast({
        message: requestError.message || mensajeError,
        type: "error",
      });
      setReportes(anterior);
      return false;
    }
  }

  function iniciarEdicion(reporte) {
    setError("");
    setAviso("");
    setEditandoId(reporte.id);
    setBorrador({
      titulo: reporte.titulo || "",
      descripcion: reporte.descripcion || "",
      prioridad: String(reporte.prioridad),
    });
  }

  async function guardarDetalles(id) {
    const cambios = {
      titulo: borrador.titulo.trim(),
      descripcion: borrador.descripcion.trim(),
      prioridad: Number(borrador.prioridad),
    };

    if (!cambios.titulo || !cambios.descripcion) {
      setError("El título y la descripción son obligatorios.");
      return;
    }

    setGuardandoId(id);
    const guardado = await actualizarReporte(
      id,
      cambios,
      "No se pudieron guardar los detalles. Intenta de nuevo."
    );
    setGuardandoId(null);
    if (guardado) {
      setEditandoId(null);
      setBorrador(null);
    }
  }

  async function cambiarEstado(id, estado) {
    await actualizarReporte(
      id,
      { estado },
      "No se pudo actualizar el estado. Intenta de nuevo."
    );
  }

  async function cambiarEntrega(id, fecha) {
    const valor = fecha || null;
    await actualizarReporte(
      id,
      { fecha_entrega: valor },
      "No se pudo guardar la fecha de entrega. Intenta de nuevo."
    );
  }

  async function borrarReporte(id) {
    if (!window.confirm("¿Borrar este reporte? Esta acción no se puede deshacer.")) {
      return;
    }

    const anterior = reportes;
    setReportes((rs) => rs.filter((r) => r.id !== id));

    const supabase = createClient();
    const { error: dbError } = await supabase.from("reportes").delete().eq("id", id);

    if (dbError) {
      setError("No se pudo borrar el reporte. Intenta de nuevo.");
      setReportes(anterior);
    }
  }

  return (
    <div className="wrap app-page-content app-page-content-wide">
      <ToastNotification
        message={toast.message}
        type={toast.type}
        onClose={() => setToast({ message: "", type: "success" })}
      />
      <div className="app-page-heading">
        <p className="app-page-eyebrow">GESTIÓN DE PROYECTO</p>
        <h1>{proyecto.nombre}</h1>
        <p className="lead">Reportes de este proyecto, divididos por tipo.</p>
      </div>

      {error && <p className="errormsg">{error}</p>}
      {aviso && <p className="hint" role="status">{aviso}</p>}

      <div className="filters">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            className={filtro === f.id ? "active" : ""}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {(filtro === "todos"
        ? TIPOS
        : TIPOS.filter((tp) => tp.id === filtro)
      ).map((tp) =>
        renderGrupo(
          `${tp.emoji} ${tp.label}`,
          reportes.filter((r) => r.tipo === tp.id && r.estado !== "resuelto"),
          tp.id
        )
      )}

      {(filtro === "todos" || filtro === "resueltos") &&
        renderGrupo(
          "✅ Resueltos",
          reportes.filter((r) => r.estado === "resuelto"),
          "resueltos"
        )}
    </div>
  );

  function renderGrupo(titulo, items, key) {
    return (
      <div className="group" key={key}>
        <h2>
          {titulo} <span className="cnt">{items.length}</span>
        </h2>
        {items.length === 0 ? (
          <div className="empty">Nada por aquí todavía.</div>
        ) : (
          items.map(renderCard)
        )}
      </div>
    );
  }

  function renderCard(r) {
    return (
      <div className={`report b-${r.tipo}`} key={r.id}>
        <div className="top">
          <button
            type="button"
            className="deletebtn"
            onClick={() => borrarReporte(r.id)}
            title="Borrar reporte"
          >
            🗑️
          </button>
          <span className={`pbadge p-${r.prioridad}`}>P{r.prioridad}</span>
        </div>
        <div className="desc">
          <Cuerpo r={r} />
        </div>
        <Adjunto r={r} />
        <div className="metaline">
          <span>
            👤 Reportado por: {r.reportado_email || "usuario anterior"}
          </span>
          <span>🕐 Creado: {fmtFecha(r.created_at)}</span>
          <span>
            📅 Entrega:{" "}
            {r.fecha_entrega ? fmtEntrega(r.fecha_entrega) : "pendiente"}
          </span>
        </div>
        {editandoId === r.id ? (
          <div className="report-edit-form">
            <label htmlFor={`report-title-${r.id}`}>Título</label>
            <input
              id={`report-title-${r.id}`}
              type="text"
              maxLength={180}
              value={borrador.titulo}
              onChange={(event) =>
                setBorrador((current) => ({
                  ...current,
                  titulo: event.target.value,
                }))
              }
              disabled={guardandoId === r.id}
            />
            <label htmlFor={`report-description-${r.id}`}>Descripción</label>
            <textarea
              id={`report-description-${r.id}`}
              maxLength={5000}
              value={borrador.descripcion}
              onChange={(event) =>
                setBorrador((current) => ({
                  ...current,
                  descripcion: event.target.value,
                }))
              }
              disabled={guardandoId === r.id}
            />
            <label htmlFor={`report-priority-${r.id}`}>Prioridad</label>
            <select
              id={`report-priority-${r.id}`}
              className="f"
              value={borrador.prioridad}
              onChange={(event) =>
                setBorrador((current) => ({
                  ...current,
                  prioridad: event.target.value,
                }))
              }
              disabled={guardandoId === r.id}
            >
              <option value="1">1 — Alta</option>
              <option value="2">2 — Media</option>
              <option value="3">3 — Baja</option>
            </select>
            <div className="report-edit-actions">
              <button
                type="button"
                className="report-edit-cancel"
                onClick={() => {
                  setEditandoId(null);
                  setBorrador(null);
                }}
                disabled={guardandoId === r.id}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="report-edit-save"
                onClick={() => guardarDetalles(r.id)}
                disabled={guardandoId === r.id}
              >
                {guardandoId === r.id ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="report-edit-trigger"
            onClick={() => iniciarEdicion(r)}
          >
            Editar título, descripción y prioridad
          </button>
        )}
        <div className="entregarow">
          <label>Fecha aproximada de entrega</label>
          <input
            type="date"
            value={r.fecha_entrega ?? ""}
            onChange={(e) => cambiarEntrega(r.id, e.target.value)}
          />
        </div>
        <div className="statusrow">
          {ESTADOS.map((e) => (
            <button
              key={e.id}
              className={r.estado === e.id ? e.cls : ""}
              onClick={() => cambiarEstado(r.id, e.id)}
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
}
