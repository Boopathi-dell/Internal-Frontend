import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function ProfilePhotoModal({ photo, onClose }) {
  useEffect(() => {
    if (!photo?.src) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [photo, onClose]);

  if (!photo?.src) return null;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1.25rem",
        zIndex: 10050
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-card, #ffffff)",
          border: "1px solid var(--border-color, #e2e8f0)",
          borderRadius: "22px",
          padding: "1.25rem",
          maxWidth: "420px",
          width: "100%",
          boxShadow: "0 25px 60px rgba(0, 0, 0, 0.45)",
          textAlign: "center",
          position: "relative"
        }}
      >
        <button
          type="button"
          onClick={onClose}
          title="Close"
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            border: "1px solid var(--border-color, #e2e8f0)",
            background: "var(--bg-main, #f1f5f9)",
            color: "var(--text-main, #0f172a)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer"
          }}
        >
          <X size={18} />
        </button>

        <div style={{
          marginTop: "0.5rem",
          display: "flex",
          justifyContent: "center"
        }}>
          <img
            src={photo.src}
            alt={photo.title || "Profile Photo"}
            style={{
              width: "min(340px, 78vw)",
              height: "min(340px, 78vw)",
              objectFit: "cover",
              borderRadius: "18px",
              border: "3px solid var(--primary, #4f46e5)",
              boxShadow: "0 12px 30px rgba(79, 70, 229, 0.25)"
            }}
          />
        </div>

        {(photo.title || photo.subtitle) && (
          <div style={{ marginTop: "1rem" }}>
            {photo.title && (
              <div style={{ fontSize: "1.05rem", fontWeight: "800", color: "var(--text-main, #0f172a)" }}>
                {photo.title}
              </div>
            )}
            {photo.subtitle && (
              <div style={{ fontSize: "0.82rem", color: "var(--text-muted, #64748b)", marginTop: "2px" }}>
                {photo.subtitle}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
