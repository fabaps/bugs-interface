"use client";

import { useEffect } from "react";

export default function ToastNotification({ message, type = "success", onClose }) {
  useEffect(() => {
    if (!message || type === "loading") return undefined;
    const timeout = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(timeout);
  }, [message, onClose, type]);

  if (!message) return null;

  return (
    <div
      className={`app-toast app-toast-${type}`}
      role={type === "error" ? "alert" : "status"}
      aria-live={type === "error" ? "assertive" : "polite"}
    >
      {type === "loading" && (
        <span className="login-spinner" aria-hidden="true" />
      )}
      <span>{message}</span>
      {type !== "loading" && (
        <button type="button" onClick={onClose} aria-label="Cerrar notificación">
          ×
        </button>
      )}
    </div>
  );
}
