import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n, type TranslationKey } from "../../i18n";

export type ModalTone = "info" | "success" | "warning" | "danger";
export type ModalSize = "sm" | "md" | "lg";

export interface AppModalProps {
  open: boolean;
  title: string;
  description?: string;
  tone?: ModalTone;
  size?: ModalSize;
  children?: ReactNode;
  beforeCancel?: (pending: boolean) => ReactNode;
  actionsClassName?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  confirmOnEnter?: boolean;
  closeOnBackdrop?: boolean;
  initialFocus?: "first" | "cancel";
  error?: string;
  resetKey?: string | number;
  onConfirm?: () => void | Promise<void>;
  onCancel: () => void;
}

const FOCUSABLE = "a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])";

export function AppModal({ open, title, description, tone = "info", size = "md", children, beforeCancel, actionsClassName, confirmLabel, cancelLabel, confirmDisabled = false, busy = false, busyLabel, confirmOnEnter = false, closeOnBackdrop = false, initialFocus = "first", error, resetKey, onConfirm, onCancel }: AppModalProps) {
  const { t } = useI18n();
  const [internalError, setInternalError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const portal = typeof document === "undefined" ? null : document.getElementById("app-modal-root") ?? document.body;

  useEffect(() => {
    if (!open || !portal) return;
    if (!wasOpen.current) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      wasOpen.current = true;
    }
    const root = document.getElementById("root");
    const previousInert = root?.inert ?? false;
    const previousAriaHidden = root?.getAttribute("aria-hidden");
    const previousOverflow = document.body.style.overflow;
    if (root) { root.inert = true; root.setAttribute("aria-hidden", "true"); }
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      const cancel = panel?.querySelector<HTMLElement>("[data-modal-cancel]");
      const autofocus = panel?.querySelector<HTMLElement>("[data-modal-autofocus]");
      const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
      (initialFocus === "cancel" ? cancel : autofocus ?? first)?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (root) { root.inert = previousInert; if (previousAriaHidden == null) root.removeAttribute("aria-hidden"); else root.setAttribute("aria-hidden", previousAriaHidden); }
      document.body.style.overflow = previousOverflow;
      if (wasOpen.current) {
        wasOpen.current = false;
        window.requestAnimationFrame(() => { if (openerRef.current?.isConnected) openerRef.current.focus(); });
      }
    };
  }, [open, portal, initialFocus]);

  useEffect(() => { setInternalError(""); }, [open, resetKey]);
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const active = document.activeElement;
    if (panel && !panel.contains(active)) panel.querySelector<HTMLElement>("[data-modal-autofocus]")?.focus();
  });

  const handleConfirm = async () => {
    if (!onConfirm || busy || submitting || confirmDisabled) return;
    setInternalError("");
    setSubmitting(true);
    try { await onConfirm(); }
    catch (cause) { setInternalError(cause instanceof Error ? cause.message : "error.actionFailed"); }
    finally { setSubmitting(false); }
  };
  const pending = busy || submitting;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!pending) onCancel();
      return;
    }
    if (event.key === "Enter" && confirmOnEnter && (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleConfirm();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(element => element.offsetParent !== null);
    if (!items.length) { event.preventDefault(); panelRef.current?.focus(); return; }
    const first = items[0]; const last = items[items.length - 1];
    if (panelRef.current && !panelRef.current.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

    if (!open || !portal) return null;
  const visibleError = error ?? internalError;
  const translatedError = visibleError.includes(".") ? t(visibleError as TranslationKey) : visibleError;

  return createPortal(<div className="app-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && closeOnBackdrop && !pending) onCancel(); }}>
    <section ref={panelRef} className={`app-modal app-modal--${tone} app-modal--${size}`} role={tone === "danger" ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="app-modal-title" aria-describedby={description ? "app-modal-description" : undefined} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="app-modal-header"><div><h2 id="app-modal-title">{title}</h2>{description && <p id="app-modal-description">{description}</p>}</div><button type="button" className="icon-button app-modal-close" aria-label={t("modal.close" as TranslationKey)} disabled={pending} onClick={onCancel}><X size={18} /></button></header>
      {children && <div className="app-modal-body" inert={pending} aria-busy={pending}>{children}</div>}
      {translatedError && <div className="app-modal-error" role="alert"><span aria-hidden="true">!</span><p>{translatedError}</p></div>}
      <footer className={`app-modal-actions${actionsClassName ? ` ${actionsClassName}` : ""}`}>
        {beforeCancel?.(pending)}
        {cancelLabel && <button type="button" className="button button--secondary" data-modal-cancel onClick={onCancel} disabled={pending}>{cancelLabel}</button>}
        {confirmLabel && <button type="button" className={`button button--primary${tone === "danger" ? " button--danger" : ""}`} onClick={() => void handleConfirm()} disabled={pending || confirmDisabled}>{pending ? busyLabel ?? t("modal.saving" as TranslationKey) : confirmLabel}</button>}
      </footer>
    </section>
  </div>, portal);
}
