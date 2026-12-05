import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n, type TranslationKey } from "../i18n";
import { TUTORIAL_STEPS, tutorialStepIndex, type TutorialStepId } from "./machine";

type Rect = { top: number; left: number; width: number; height: number };

function findTarget(target: string, entityId?: string): HTMLElement | null {
  if (!target) return null;
  const elements = document.querySelectorAll<HTMLElement>("[data-tutorial-target]");
  return [...elements].find(item => item.dataset.tutorialTarget === target && (!entityId || item.dataset.tutorialId === entityId) && item.offsetParent !== null) ?? null;
}

export function TutorialGuide({ step, targetId, error, suspended = false, onSkip, onFinish }: {
  step: TutorialStepId;
  targetId?: string;
  error?: string;
  suspended?: boolean;
  onSkip: () => void;
  onFinish: () => void;
}) {
  const { t } = useI18n();
  const targetRef = useRef<HTMLElement | null>(null);
  const [rects, setRects] = useState<Rect[]>([]);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 24, left: 24 });
  const [ready, setReady] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);
  const active = TUTORIAL_STEPS.find(item => item.id === step)!;
  const index = tutorialStepIndex(step);
  const total = TUTORIAL_STEPS.length;

  useLayoutEffect(() => {
    if (suspended) return;
    let frame = 0;
    let observer: MutationObserver | undefined;
    const update = () => {
      const target = findTarget(active.target, targetId);
      if (!target) { setRects([]); setReady(true); return; }
      if (targetRef.current !== target) {
        targetRef.current = target;
        target.scrollIntoView({ block: "center", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
      const highlightTargets = [target];
      if (step === "team.name") {
        const addMember = findTarget("team-add-member");
        if (addMember) highlightTargets.push(addMember);
      }
      if (step.endsWith(".person") || step.endsWith(".role")) {
        const options = target.closest<HTMLElement>(".suggestion-combobox")?.querySelector<HTMLElement>(".suggestion-combobox-list:not([hidden])");
        if (options) highlightTargets.push(options);
      }
      const boxes = highlightTargets.map(item => item.getBoundingClientRect());
      const spotlight = boxes.reduce((union, box) => ({
        top: Math.min(union.top, box.top),
        left: Math.min(union.left, box.left),
        right: Math.max(union.right, box.right),
        bottom: Math.max(union.bottom, box.bottom),
      }), { top: boxes[0].top, left: boxes[0].left, right: boxes[0].right, bottom: boxes[0].bottom });
      setRects([{ top: spotlight.top - 7, left: spotlight.left - 7, width: spotlight.right - spotlight.left + 14, height: spotlight.bottom - spotlight.top + 14 }]);

      const cardBox = cardRef.current?.getBoundingClientRect();
      const cardWidth = cardBox?.width || Math.min(360, window.innerWidth - 24);
      const cardHeight = cardBox?.height || Math.min(260, Math.max(170, window.innerHeight * 0.44));
      const left = Math.min(window.innerWidth - cardWidth - 12, Math.max(12, boxes[0].left + boxes[0].width / 2 - cardWidth / 2));
      const gap = 18;
      const minTop = 12;
      const maxTop = Math.max(minTop, window.innerHeight - cardHeight - 12);
      const candidates = [boxes[0].bottom + gap, boxes[0].top - cardHeight - gap]
        .map(top => Math.max(minTop, Math.min(maxTop, top)));
      const protectedBoxes = [
        ...boxes,
        ...[...document.querySelectorAll<HTMLElement>(`[data-tutorial-allowed-when="${CSS.escape(step)}"]`)]
          .filter(item => item.offsetParent !== null && !highlightTargets.includes(item))
          .map(item => item.getBoundingClientRect()),
      ];
      const overlap = (top: number) => protectedBoxes.reduce((area, box) => {
        const width = Math.max(0, Math.min(left + cardWidth, box.right) - Math.max(left, box.left));
        const height = Math.max(0, Math.min(top + cardHeight, box.bottom) - Math.max(top, box.top));
        return area + width * height;
      }, 0);
      const isMobileAssignmentStep = step === "assignment.save" && window.matchMedia("(max-width: 620px)").matches;
      const hasAssignmentDay = isMobileAssignmentStep && target.querySelector('input[type="checkbox"]:checked') !== null;
      const chosen = isMobileAssignmentStep
        ? hasAssignmentDay ? minTop : maxTop
        : candidates.find(top => overlap(top) === 0) ?? candidates.sort((a, b) => overlap(a) - overlap(b))[0];
      setPosition({ top: chosen, left });
      setReady(true);
    };
    const updateAssignmentPosition = (event: Event) => {
      if (step === "assignment.save" && event.target instanceof HTMLInputElement && event.target.type === "checkbox" && targetRef.current?.contains(event.target)) update();
    };
    frame = requestAnimationFrame(update);
    observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "open", "aria-expanded"] });
    document.addEventListener("change", updateAssignmentPosition, true);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); document.removeEventListener("change", updateAssignmentPosition, true); window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [active.target, step, targetId, suspended]);

  useEffect(() => {
    if (suspended) return;
    const allowedNext = (element: Element | null) => element instanceof HTMLElement && element.dataset.tutorialAllowedWhen === step;
    const allowed = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false;
      if (target.closest("[data-tutorial-exclude='true']")) return false;
      if (target.closest("[data-tutorial-control]")) return true;
      if (target.closest("[data-tutorial-target]")) {
        const element = target.closest<HTMLElement>("[data-tutorial-target]")!;
        if (element.dataset.tutorialTarget === active.target && (!targetId || element.dataset.tutorialId === targetId)) return true;
      }
      if (allowedNext(target.closest("[data-tutorial-allowed-when]"))) return true;
      const combobox = target.closest<HTMLElement>(".suggestion-combobox");
      if (combobox) {
        const field = combobox.querySelector<HTMLElement>("[data-tutorial-target]");
        if (field?.dataset.tutorialTarget === active.target && (!targetId || field.dataset.tutorialId === targetId)) return true;
        if (combobox.querySelector<HTMLElement>(`[data-tutorial-allowed-when="${CSS.escape(step)}"]`)) return true;
      }
      return false;
    };
    const modalAllowed = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest(".app-modal-backdrop"));
    const preventOutside = (event: Event) => {
      const targetRegion = findTarget(active.target, targetId);
      const submitBelongsToTarget = event.type === "submit" && event.target instanceof HTMLFormElement && Boolean(targetRegion && event.target.contains(targetRegion));
      if (allowed(event.target) || submitBelongsToTarget || modalAllowed(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };
    const keydown = (event: KeyboardEvent) => {
      if (modalAllowed(event.target)) return;
      if (event.key === "Tab") {
        const currentTarget = findTarget(active.target, targetId);
        const nextTarget = [...document.querySelectorAll<HTMLElement>("[data-tutorial-allowed-when]")]
          .find(item => item.dataset.tutorialAllowedWhen === step && item.offsetParent !== null && !item.matches(":disabled"));
        if (step !== "team.name" && !event.shiftKey && currentTarget && event.target instanceof Node && currentTarget.contains(event.target) && nextTarget) {
          event.preventDefault();
          event.stopPropagation();
          nextTarget.focus();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const regions = [
          findTarget(active.target, targetId),
          ...document.querySelectorAll<HTMLElement>(`[data-tutorial-allowed-when="${CSS.escape(step)}"]`),
          document.querySelector<HTMLElement>("[data-tutorial-card]"),
        ].filter((item): item is HTMLElement => Boolean(item));
        const focusable = regions.flatMap(region => [
          ...(region.matches("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])") ? [region] : []),
          ...region.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])"),
        ]).filter(element => element.offsetParent !== null);
        if (!focusable.length) return;
        const current = focusable.indexOf(document.activeElement as HTMLElement);
        const next = (current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
        focusable[next].focus();
        return;
      }
      if (event.key === "Escape" || !allowed(event.target)) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      }
    };
    const focusin = (event: FocusEvent) => {
      if (allowed(event.target) || modalAllowed(event.target)) return;
      const target = findTarget(active.target, targetId);
      const skip = document.querySelector<HTMLElement>("[data-tutorial-control]");
      (target?.querySelector<HTMLElement>("button,input,select,[tabindex='0']") ?? target ?? skip)?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", preventOutside, true);
    document.addEventListener("click", preventOutside, true);
    document.addEventListener("submit", preventOutside, true);
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusin", focusin, true);
    return () => {
      document.removeEventListener("pointerdown", preventOutside, true);
      document.removeEventListener("click", preventOutside, true);
      document.removeEventListener("submit", preventOutside, true);
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", focusin, true);
    };
  }, [active.target, step, targetId, suspended]);

  if (suspended || !ready) return null;
  const portal = document.body;
  return createPortal(<div className="tutorial-layer" aria-label={t("tutorial.title")}>
    {rects.map((rect, index) => <div key={index} className="tutorial-spotlight" aria-hidden="true" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} />)}
    <section ref={cardRef} className="tutorial-card" data-tutorial-card style={{ top: position.top, left: position.left }} role="dialog" aria-modal="false" aria-labelledby="tutorial-card-title" aria-describedby="tutorial-card-copy">
      <header><span>{t("tutorial.progress", { current: Math.min(index + 1, total), total })}</span><span className="tutorial-progress-track"><i style={{ width: `${Math.min(100, (index + 1) / total * 100)}%` }} /></span></header>
      <h2 id="tutorial-card-title">{t("tutorial.title")}</h2>
      <p id="tutorial-card-copy" aria-live="polite">{t(active.instruction as TranslationKey)}</p>
      {error && <p className="tutorial-error" role="alert">{t(error as TranslationKey)}</p>}
      {!rects.length && step !== "complete" && <p className="tutorial-waiting" role="status">{t("tutorial.waiting")}</p>}
      <footer>
        <button type="button" className="button button--secondary" data-tutorial-control onClick={onSkip}>{t("tutorial.skip")}</button>
        {step === "complete" && <button type="button" className="button button--primary" data-tutorial-control onClick={onFinish}>{t("tutorial.finish")}</button>}
      </footer>
    </section>
  </div>, portal);
}
