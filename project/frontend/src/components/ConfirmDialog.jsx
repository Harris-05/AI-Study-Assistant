import { useEffect, useRef } from "react";

/* A confirmation prompt built on the native <dialog> element, so focus is
   trapped, Escape closes it and the page behind is inert without any extra
   code. Used instead of window.confirm. */
export default function ConfirmDialog({ open, title, children, confirmLabel, busyLabel, busy, onConfirm, onCancel }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const cancel = () => {
    if (!busy) onCancel();
  };

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) cancel();
      }}
    >
      <div className="dialog-body">
        <h2 id="dialog-title" className="dialog-title">
          {title}
        </h2>
        <div className="dialog-text">{children}</div>
        <div className="dialog-actions">
          <button type="button" className="ws-btn ws-btn-quiet" onClick={cancel} disabled={busy} autoFocus>
            Cancel
          </button>
          <button type="button" className="ws-btn ws-btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
