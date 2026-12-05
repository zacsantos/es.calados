import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppModal, type ModalTone } from "./AppModal";
import { useI18n } from "../../i18n";

interface ModalBase { title: string; description?: string; tone?: ModalTone; confirmLabel?: string; cancelLabel?: string; closeOnBackdrop?: boolean }
interface AlertRequest extends ModalBase { kind: "alert" }
interface ConfirmRequest extends ModalBase { kind: "confirm"; onConfirm?: () => void | Promise<void> }
interface PromptRequest extends ModalBase { kind: "prompt"; label: string; initialValue?: string; placeholder?: string; validate?: (value: string) => string | undefined; onConfirm?: (value: string) => void | Promise<void> }
type ModalRequest = AlertRequest | ConfirmRequest | PromptRequest;
interface ModalTask { id: number; request: ModalRequest; resolve: (value: unknown) => void }
interface ModalService {
  alert: (request: Omit<AlertRequest, "kind">) => Promise<void>;
  confirm: (request: Omit<ConfirmRequest, "kind">) => Promise<boolean>;
  prompt: (request: Omit<PromptRequest, "kind">) => Promise<string | null>;
}

const ModalContext = createContext<ModalService | null>(null);
const cancelValue = (task: ModalTask) => task.request.kind === "prompt" ? null : task.request.kind === "confirm" ? false : undefined;

export function ModalProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [active, setActive] = useState<ModalTask | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const [promptError, setPromptError] = useState("");
  const activeRef = useRef<ModalTask | null>(null);
  const queue = useRef<ModalTask[]>([]);
  const nextId = useRef(0);

  const enqueue = useCallback((request: ModalRequest, resolve: (value: unknown) => void) => {
    const task = { id: ++nextId.current, request, resolve };
    if (activeRef.current) queue.current.push(task);
    else {
      activeRef.current = task;
      setActive(task);
      setPromptValue(request.kind === "prompt" ? request.initialValue ?? "" : "");
      setPromptError("");
    }
  }, []);

  const finish = useCallback((task: ModalTask, value: unknown) => {
    if (activeRef.current !== task) return;
    task.resolve(value);
    const next = queue.current.shift() ?? null;
    activeRef.current = next;
    setActive(next);
    setPromptValue(next?.request.kind === "prompt" ? next.request.initialValue ?? "" : "");
    setPromptError("");
  }, []);

  useEffect(() => () => {
    const current = activeRef.current;
    if (current) current.resolve(cancelValue(current));
    for (const task of queue.current.splice(0)) task.resolve(cancelValue(task));
    activeRef.current = null;
  }, []);

  const service = useMemo<ModalService>(() => ({
    alert: request => new Promise<void>(resolve => enqueue({ ...request, kind: "alert" }, () => resolve())),
    confirm: request => new Promise<boolean>(resolve => enqueue({ ...request, kind: "confirm" }, value => resolve(Boolean(value)))),
    prompt: request => new Promise<string | null>(resolve => enqueue({ ...request, kind: "prompt" }, value => resolve(typeof value === "string" ? value : null))),
  }), [enqueue]);

  const request = active?.request;
  const title = request?.title ?? "";
  const confirmLabel = request?.confirmLabel ?? (request?.kind === "alert" ? t("modal.gotIt") : t("modal.confirm"));
  const cancelLabel = request?.kind === "alert" ? undefined : request?.cancelLabel ?? t("common.cancel");
  const confirm = async () => {
    if (!active || !request) return;
    if (request.kind === "alert") { finish(active, undefined); return; }
    if (request.kind === "prompt") {
      const validation = request.validate?.(promptValue);
      if (validation) { setPromptError(validation); return; }
      await request.onConfirm?.(promptValue);
      finish(active, promptValue);
      return;
    }
    await request.onConfirm?.();
    finish(active, true);
  };

  return <ModalContext.Provider value={service}>{children}
    <AppModal open={Boolean(active)} resetKey={active?.id} title={title} description={request?.description} tone={request?.tone ?? "info"} confirmLabel={confirmLabel} cancelLabel={cancelLabel} closeOnBackdrop={request?.closeOnBackdrop} initialFocus={request?.kind === "confirm" && request.tone === "danger" ? "cancel" : "first"} confirmOnEnter={request?.kind === "prompt"} onConfirm={confirm} onCancel={() => { if (active) finish(active, cancelValue(active)); }}>
      {request?.kind === "prompt" && <label className="app-modal-field"><span>{request.label}</span><input data-modal-autofocus autoComplete="off" value={promptValue} placeholder={request.placeholder} onChange={event => { setPromptValue(event.target.value); setPromptError(""); }} aria-invalid={Boolean(promptError)} aria-describedby={promptError ? "modal-prompt-error" : undefined} />{promptError && <small className="field-error" id="modal-prompt-error" role="alert">{promptError}</small>}</label>}
    </AppModal>
  </ModalContext.Provider>;
}

export function useModal(): ModalService {
  const value = useContext(ModalContext);
  if (!value) throw new Error("useModal must be used inside ModalProvider");
  return value;
}
