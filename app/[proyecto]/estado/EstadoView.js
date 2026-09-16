"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

const ESTADO_LABEL = { nuevo: "En revisión", revision: "En pruebas", resuelto: "Resuelto" };
const ESTADO_CLASS = { nuevo: "on-new", revision: "on-rev", resuelto: "on-done" };

const TIPO_EMOJI = { bug: "🐞", mejora: "✨", recomendacion: "💡" };
const TIPO_LABEL = { bug: "Bug", mejora: "Mejora", recomendacion: "Cambio Personalizado" };

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// "YYYY-MM-DD" -> "YYYY-MM"
function mesDe(ymd) {
  return ymd.slice(0, 7);
}

function labelMes(yyyyMm) {
  const [y, m] = yyyyMm.split("-").map(Number);
  return `${MESES[m - 1]} ${y}`;
}

// "YYYY-MM-DD" -> fecha del lunes de esa semana, como "YYYY-MM-DD"
function semanaDe(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  const dia = fecha.getDay();
  const diffALunes = dia === 0 ? -6 : 1 - dia;
  fecha.setDate(fecha.getDate() + diffALunes);
  const yy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, "0");
  const dd = String(fecha.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function labelSemana(lunesYmd) {
  const [y, m, d] = lunesYmd.split("-").map(Number);
  const lunes = new Date(y, m - 1, d);
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);
  const fmt = (dt) => dt.toLocaleDateString("es", { day: "numeric", month: "short" });
  return `${fmt(lunes)} – ${fmt(domingo)}`;
}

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

export default function EstadoView({ proyecto, reportes }) {
  const [vista, setVista] = useState("mensual");
  const [seleccionado, setSeleccionado] = useState(null);

  function renderCard(r, { showTipo = false, entregaTag = false } = {}) {
    return (
      <div className={`report b-${r.tipo}`} key={r.id}>
        <div className="top">
          {showTipo && (
            <span className="tipobadge">
              {TIPO_EMOJI[r.tipo]} {TIPO_LABEL[r.tipo]}
            </span>
          )}
          <span className={`pbadge p-${r.prioridad}`}>P{r.prioridad}</span>
        </div>
        <div className="desc">
          <Cuerpo r={r} />
        </div>
        <Adjunto r={r} />
        <div className="metaline">
          <span>👤 {r.nombre}</span>
          <span>🕐 Creado: {fmtFecha(r.created_at)}</span>
          {entregaTag && r.fecha_entrega ? (
            <span className="entregatag">📅 Entrega: {fmtEntrega(r.fecha_entrega)}</span>
          ) : (
            <span>
              📅 Entrega:{" "}
              {r.fecha_entrega ? fmtEntrega(r.fecha_entrega) : "pendiente"}
            </span>
          )}
        </div>
        <div className="statusrow">
          <span className={`pill ${ESTADO_CLASS[r.estado]}`}>
            {ESTADO_LABEL[r.estado]}
          </span>
        </div>
      </div>
    );
  }

  function KanbanCard({ r }) {
    const titulo =
      r.titulo ||
      (r.tipo === "bug" ? r.que_paso : r.descripcion) ||
      "";
    return (
      <div
        className={`kanban-card b-${r.tipo}`}
        onClick={() => setSeleccionado(r)}
      >
        <div className="kanban-card-top">
          <span className="tipobadge">{TIPO_EMOJI[r.tipo]}</span>
          <span className={`pbadge p-${r.prioridad}`}>P{r.prioridad}</span>
        </div>
        <div className="kanban-card-title">
          {titulo.length > 70 ? `${titulo.slice(0, 70)}…` : titulo}
        </div>
        <div className="kanban-card-meta">
          <span className={`pill ${ESTADO_CLASS[r.estado]}`}>{ESTADO_LABEL[r.estado]}</span>
          <span>📅 {fmtEntrega(r.fecha_entrega)}</span>
        </div>
        <button
          type="button"
          className="kanban-card-detalle"
          onClick={() => setSeleccionado(r)}
        >
          Ver detalles
        </button>
      </div>
    );
  }

  const conFecha = reportes.filter((r) => r.fecha_entrega);
  const sinFecha = reportes.filter((r) => !r.fecha_entrega);

  const claveDe = vista === "semanal" ? semanaDe : mesDe;
  const labelDe = vista === "semanal" ? labelSemana : labelMes;

  const claves = [...new Set(conFecha.map((r) => claveDe(r.fecha_entrega)))].sort();
  const columnas = claves.map((clave) => ({
    clave,
    label: labelDe(clave),
    items: conFecha
      .filter((r) => claveDe(r.fecha_entrega) === clave)
      .sort((a, b) => a.fecha_entrega.localeCompare(b.fecha_entrega)),
  }));

  return (
    <>
      <div className="wrap wrap-estado">
        <div className="topbar">
          <div className="brand">
            <span className={`mark${proyecto.logo ? " haslogo" : ""}`}>
              {proyecto.logo ? (
                <Image src={proyecto.logo} alt={proyecto.nombre} width={34} height={34} priority />
              ) : (
                proyecto.ico
              )}
            </span>
            <div>
              <div className="who">{proyecto.nombre}</div>
              <div className="by">Soporte por RebelCoderz</div>
            </div>
          </div>
          <div className="tabs">
            <Link href={`/${proyecto.id}`}>Reportar</Link>
            <button className="active">Panel</button>
          </div>
        </div>

        <div className="narrow">
          <h1>Estado de tus reportes</h1>
          <p className="lead">
            Aquí puedes ver cómo va cada reporte. Esta vista es solo de lectura.
          </p>
        </div>

        <div className="kanban-toggle">
          <button
            className={vista === "semanal" ? "active" : ""}
            onClick={() => setVista("semanal")}
          >
            Semanal
          </button>
          <button
            className={vista === "mensual" ? "active" : ""}
            onClick={() => setVista("mensual")}
          >
            Mensual
          </button>
        </div>

        {columnas.length === 0 ? (
          <div className="empty">Nada con fecha de entrega todavía.</div>
        ) : (
          <div className="kanban">
            {columnas.map((col) => (
              <div className="kanban-col" key={col.clave}>
                <div className="kanban-col-header">
                  <span>{col.label}</span>
                  <span className="cnt">{col.items.length}</span>
                </div>
                {col.items.map((r) => (
                  <KanbanCard r={r} key={r.id} />
                ))}
              </div>
            ))}
          </div>
        )}

        {sinFecha.length > 0 && (
          <div className="narrow">
            <p className="lead" style={{ fontSize: "13px", margin: "16px 0 6px" }}>
              Sin fecha asignada
            </p>
            {sinFecha.map((r) => renderCard(r, { showTipo: true }))}
          </div>
        )}

        <footer className="footlink">
          <Link href="/login">🔒 Equipo RebelCoderz</Link>
        </footer>
      </div>

      {seleccionado && (
        <div className="modal-overlay" onClick={() => setSeleccionado(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setSeleccionado(null)}
              aria-label="Cerrar"
            >
              ✕
            </button>
            {renderCard(seleccionado, { showTipo: true, entregaTag: true })}
          </div>
        </div>
      )}
    </>
  );
}
