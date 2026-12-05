import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, CircleHelp, Copy, Download, FileSpreadsheet, FileText, GitBranch, LayoutGrid, LoaderCircle, MoreHorizontal, Pencil, Plus, RotateCcw, Sparkles, Table2, Trash2, Users } from "lucide-react";
import { adicionarLigacao, atribuicoesDoDia, criarId, criarOuObterCargo, criarOuObterPessoa, normalizarNome, removerAtribuicao, removerCargoDaEscala, removerDia, removerPessoaDaEscala, validarAtribuicao, type Escala, type ModoTrocaMes } from "@escalados/domain";
import { useScheduleController } from "../controllers/useScheduleController";
import { MemoryScheduleRepository } from "../tutorial/MemoryScheduleRepository";
import { advanceTutorialStep, type TutorialEvent, type TutorialStepId } from "../tutorial/machine";
import { TutorialGuide } from "../tutorial/TutorialGuide";
import { useModal } from "../components/modal/ModalProvider";
import { AppModal } from "../components/modal/AppModal";
import { UpdateBanner } from "../components/UpdateBanner";
import { exportarExcel, exportarPdfGrafo, exportarPdfPlanilha, exportarPng, exportarPngPlanilha } from "../exports/exporters";
import { Calendar, MonthControls } from "./Calendar";
import { GraphView } from "./GraphView";
import { DateCombobox } from "./DateCombobox";
import { RoleCombobox } from "./RoleCombobox";
import { Spreadsheet } from "./Spreadsheet";
import { TeamManager } from "./TeamManager";
import { AssignmentOverview } from "./AssignmentOverview";
import { LanguageFlags, useI18n, type TranslationKey } from "../i18n";

type Tab = "calendario" | "cadastro" | "resultado";
type ResultMode = "grafo" | "planilha";
type MonthDialogStep = "pick" | "choose" | "confirm";
type MonthTarget = { year: number; month: number };
const MES_ATUAL = new Date().getMonth() + 1;
const ANO_ATUAL = new Date().getFullYear();
const SPLASH_BRAND = "es.calados.com.br";
const TUTORIAL_AUTO_OFF_KEY = "escalados.tutorial-auto-off";
function BrandWithLanguages() {
  const { t } = useI18n();
  return <div className="brand-group"><a href="#inicio" className="brand" aria-label={t("brand.home")}><img src="/brand-mark.svg" className="brand-mark" alt="" aria-hidden="true" />es.calados</a><LanguageFlags /></div>;
}
const quantidadeDeTimes = (escala: Escala) => {
  const times = (escala as Escala & { times?: unknown }).times;
  return Array.isArray(times) ? times.length : 0;
};

function navegarTabsComSetas(event: React.KeyboardEvent<HTMLButtonElement>) {
  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const tabs = [...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])];
  if (!tabs.length) return;
  event.preventDefault();
  const current = tabs.indexOf(event.currentTarget);
  const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].focus();
  tabs[next].click();
}

function Splash({ onDone, loading, reducedMotion, leaving, skipLabel, loadingLabel }: { onDone: () => void; loading: boolean; reducedMotion: boolean; leaving: boolean; skipLabel: string; loadingLabel: string }) {
  const [typed, setTyped] = useState(reducedMotion ? SPLASH_BRAND : "");
  const [finished, setFinished] = useState(false);
  const intervalRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setTyped(SPLASH_BRAND);
      setFinished(true);
      onDone();
      return;
    }
    let index = 0;
    intervalRef.current = window.setInterval(() => {
      index += 1; setTyped("es.calados.com.br".slice(0, index));
      if (index >= SPLASH_BRAND.length) {
        if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
        timeoutRef.current = window.setTimeout(() => { setFinished(true); onDone(); }, 420);
      }
    }, 48);
    return () => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, [onDone, reducedMotion]);

  const skip = () => {
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    setTyped(SPLASH_BRAND);
    setFinished(true);
    onDone();
  };

  return <div className={`splash ${leaving ? "is-leaving" : ""}`} role="status" aria-live="polite"><div className="splash-content"><div className="splash-mark"><img src="/brand-mark.svg" className="brand-mark" alt="" aria-hidden="true" />{typed}{!finished && !reducedMotion && <span className="typing-caret" />}</div>{loading && <p className="splash-loading"><LoaderCircle className="spin" size={17} />{loadingLabel}</p>}</div>{!finished && !reducedMotion && <button type="button" className="splash-skip" onClick={skip}>{skipLabel} <span>↗</span></button>}</div>;
}

function LegacyResolution({ escalas, error, onKeep, onHelp, helpRef }: { escalas: Escala[]; error: string; onKeep: (id: string) => Promise<boolean>; onHelp: () => void; helpRef: React.Ref<HTMLButtonElement> }) {
  const { locale, t, plural, monthLabel } = useI18n();
  const [selectedId, setSelectedId] = useState(escalas[0]?.id ?? "");
  const [confirmation, setConfirmation] = useState("");
  const [confirmationByUser, setConfirmationByUser] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");
  const [operationError, setOperationError] = useState("");
  const excludedCount = Math.max(0, escalas.length - 1);
  const readyToKeep = selectedId && confirmationByUser && confirmation.trim() === "Confirmar" && !saving;

  const exportScale = async (scale: Escala, format: "png" | "pdf" | "excel") => {
    setExporting(`${scale.id}:${format}`); setExportError("");
    try {
      if (format === "png") await exportarPngPlanilha(scale, locale, true);
      else if (format === "pdf") await exportarPdfPlanilha(scale, locale, true);
      else await exportarExcel(scale, locale, true);
    } catch { setExportError("monthChange.exportFailure"); }
    finally { setExporting(""); }
  };

  const confirmKeep = async () => {
    if (!readyToKeep) throw new Error("error.legacySelection");
    setSaving(true); setOperationError("");
    try {
      const kept = await onKeep(selectedId);
      if (!kept) throw new Error(error || "error.resolveLegacy");
      setConfirmOpen(false);
      setConfirmation(""); setConfirmationByUser(false);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : error || "error.resolveLegacy";
      setOperationError(message);
      throw new Error(message);
    } finally { setSaving(false); }
  };

  return <main className="legacy-resolution-shell">
    <header className="topbar topbar--welcome"><BrandWithLanguages /><span className="local-label"><span className="status-dot" />{t("welcome.storage")}</span><button ref={helpRef} type="button" className="icon-button top-action" aria-label={t("tutorial.title")} title={t("tutorial.title")} onClick={onHelp}><CircleHelp size={17} /></button></header>
    <section className="legacy-resolution-card" aria-labelledby="legacy-resolution-title">
      <span className="eyebrow">{t("welcome.eyebrow")}</span>
      <h1 id="legacy-resolution-title">{t("monthChange.legacyTitle")}</h1>
      <p className="legacy-resolution-intro">{t("monthChange.legacyDescription", { count: escalas.length })}</p>
      <div className="legacy-scale-list">{escalas.map(scale => {
        const title = `${monthLabel(scale.ano, scale.mes)} · ${scale.nome}`;
        return <article className={`legacy-scale-card${selectedId === scale.id ? " is-selected" : ""}`} key={scale.id}>
          <label className="legacy-scale-choice"><input type="radio" name="legacy-month" value={scale.id} checked={selectedId === scale.id} onChange={() => { setSelectedId(scale.id); setConfirmation(""); setConfirmationByUser(false); setOperationError(""); setExportError(""); }} /><span><strong>{title}</strong><small>{plural(scale.dias.length, "calendar.selectedCount")} · {plural(scale.pessoas.length, "form.peopleCount")} · {plural(scale.cargos.length, "form.rolesCount")} · {plural(scale.atribuicoes.length, "form.assignmentsCount")} · {plural(scale.ligacoes.length, "confirm.linkRemoval")}</small></span></label>
          <details className="legacy-export-details"><summary>{t("monthChange.legacyPreview")}</summary>
            <div className="legacy-export-buttons">
              <button type="button" className="export-button" disabled={Boolean(exporting)} onClick={() => void exportScale(scale, "png")}><Download size={15} />{t("monthChange.exportPng")}</button>
              <button type="button" className="export-button" disabled={Boolean(exporting)} onClick={() => void exportScale(scale, "pdf")}><FileText size={15} />{t("monthChange.exportPdf")}</button>
              <button type="button" className="export-button" disabled={Boolean(exporting)} onClick={() => void exportScale(scale, "excel")}><FileSpreadsheet size={15} />{t("monthChange.exportExcel")}</button>
              {exporting.startsWith(`${scale.id}:`) && <span className="legacy-export-status" role="status"><LoaderCircle className="spin" size={14} />{t("monthChange.exporting")}</span>}
            </div>
            <div className="legacy-export-preview">
              <div className="spreadsheet-card"><div className="spreadsheet-title"><div><span className="eyebrow">{monthLabel(scale.ano, scale.mes).toUpperCase()}</span><h3>{scale.nome}</h3></div></div><Spreadsheet escala={scale} /></div>
            </div>
          </details>
        </article>;
      })}</div>
      <section className="legacy-confirm-panel">
        {excludedCount > 0 && <p className="legacy-delete-count">{plural(excludedCount, "monthChange.legacyWillDelete")}</p>}
        <p>{t("monthChange.legacyPrompt")}</p>
        {exportError && <div className="inline-error" role="alert"><AlertCircle size={15} />{t(exportError as TranslationKey)}</div>}
        {error && <div className="inline-error" role="alert"><AlertCircle size={15} />{t(error as TranslationKey)}</div>}
        <div className="legacy-resolution-actions"><button type="button" className="button button--secondary" disabled={saving} onClick={() => { setSelectedId(""); setConfirmation(""); setConfirmationByUser(false); setOperationError(""); setExportError(""); }}>{t("monthChange.legacyCancel")}</button><button type="button" className="button button--primary" disabled={!selectedId || saving} onClick={() => { setConfirmation(""); setConfirmationByUser(false); setOperationError(""); setConfirmOpen(true); }}>{t("monthChange.legacyConfirm")}</button></div>
      </section>
    </section>
    <footer className="welcome-footer">{t("welcome.footer")}</footer>
    <AppModal open={confirmOpen} title={t("monthChange.legacyPrompt")} description={plural(excludedCount, "monthChange.legacyWillDelete")} tone="danger" confirmLabel={t("monthChange.legacyConfirm")} cancelLabel={t("common.cancel")} confirmDisabled={!readyToKeep} busy={saving} onConfirm={confirmKeep} onCancel={() => { setConfirmOpen(false); setConfirmation(""); setConfirmationByUser(false); setOperationError(""); }} error={operationError}>
      <label className="app-modal-field"><span>{t("monthChange.confirmWord")}</span><input data-modal-autofocus autoComplete="off" name="legacy-resolution-confirm" value={confirmation} onChange={event => { setConfirmation(event.target.value); setConfirmationByUser(true); }} aria-invalid={Boolean(operationError)} /></label>
    </AppModal>
  </main>;
}

export default function App() {
  const [tutorialRepository] = useState(() => new MemoryScheduleRepository());
  const [tutorialSessionMode, setTutorialSessionMode] = useState(false);
  const controller = useScheduleController(tutorialSessionMode ? tutorialRepository : undefined);
  return <><UpdateBanner beforeUpdate={async () => !tutorialSessionMode && await controller.prepararAtualizacao()} /><AppContent controller={controller} tutorialRepository={tutorialRepository} tutorialSessionMode={tutorialSessionMode} setTutorialSessionMode={setTutorialSessionMode} /></>;
}

function AppContent({ controller, tutorialRepository, tutorialSessionMode, setTutorialSessionMode }: { controller: ReturnType<typeof useScheduleController>; tutorialRepository: MemoryScheduleRepository; tutorialSessionMode: boolean; setTutorialSessionMode: (value: boolean) => void }) {
  const { locale, t, plural, formatDate, monthLabel } = useI18n();
  const modal = useModal();
  const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(2020, index, 1)));
  const { escala, escalas, carregando, estadoSalvamento, trocandoMes, erro, alterar } = controller;
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [animationDone, setAnimationDone] = useState(false);
  const [transitionReady, setTransitionReady] = useState(false);
  const [focusResultsOnOpen, setFocusResultsOnOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("calendario");
  const [cadastroView, setCadastroView] = useState<"individual" | "times">("individual");
  const [resultMode, setResultMode] = useState<ResultMode>("planilha");
  const [date, setDate] = useState("");
  const [creationName, setCreationName] = useState("");
  const [newMonth, setNewMonth] = useState(MES_ATUAL);
  const [newYear, setNewYear] = useState(ANO_ATUAL);
  const [jumpMonth, setJumpMonth] = useState(MES_ATUAL);
  const [jumpYear, setJumpYear] = useState(ANO_ATUAL);
  const [monthTarget, setMonthTarget] = useState<MonthTarget | null>(null);
  const [monthModalOpen, setMonthModalOpen] = useState(false);
  const [monthDialogStep, setMonthDialogStep] = useState<MonthDialogStep>("pick");
  const [confirmWord, setConfirmWord] = useState("");
  const [confirmWordByUser, setConfirmWordByUser] = useState(false);
  const [monthChangeError, setMonthChangeError] = useState("");
  const monthChangeMode = useRef<ModoTrocaMes>("copiar");
  const [managerExpanded, setManagerExpanded] = useState(() => !window.matchMedia("(max-width: 620px)").matches);
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [savedToast, setSavedToast] = useState("");
  const [tutorialInviteOpen, setTutorialInviteOpen] = useState(false);
  const [tutorialInviteError, setTutorialInviteError] = useState("");
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialPending, setTutorialPending] = useState(false);
  const [tutorialStep, setTutorialStep] = useState<TutorialStepId>("create");
  const tutorialStepRef = useRef<TutorialStepId>("create");
  const [tutorialTargetId, setTutorialTargetId] = useState("");
  const [tutorialError, setTutorialError] = useState("");
  const [tutorialModal, setTutorialModal] = useState<"rename" | "delete" | null>(null);
  const [tutorialRenameName, setTutorialRenameName] = useState("");
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 620px)").matches);
  const tutorialContext = useRef({ scheduleId: "", previousName: "", dayId: "", personId: "", assignmentId: "", teamId: "", allocationId: "", teamAssignmentIds: [] as string[], graphLinkId: "" });
  const savedView = useRef<{ tab: Tab; cadastroView: "individual" | "times"; resultMode: ResultMode; date: string }>({ tab: "calendario", cadastroView: "individual", resultMode: "planilha", date: "" });
  const autoInviteChecked = useRef(false);
  const restoreFocusAfterTutorial = useRef(false);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const graphRef = useRef<HTMLDivElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const scaleActionsMenuRef = useRef<HTMLDetailsElement>(null);
  const finishAnimation = useCallback(() => setAnimationDone(true), []);

  const moveTutorial = (event: TutorialEvent, targetId = "") => {
    if (!tutorialActive) return;
    const current = tutorialStepRef.current;
    let next = advanceTutorialStep(current, event);
    if (current === "create" && event === "scheduleCreated" && isMobile) next = "rename.menu";
    if (current === "graph.link.remove" && event === "graphLinkRemoved" && isMobile) next = "schedule.delete.menu";
    if (current === "graph.link.first" && event === "graphLinkStarted") targetId = tutorialContext.current.teamAssignmentIds.find(id => id !== targetId) ?? "";
    if (current === "graph.link.second" && event === "graphLinked") targetId = tutorialContext.current.teamAssignmentIds[0] ?? "";
    if (current === "results.graph" && event === "graphOpened") targetId = tutorialContext.current.teamAssignmentIds[0] ?? "";
    if (current === "team.assign.open" && event === "teamAssignOpened") targetId = tutorialContext.current.dayId;
    if (current === "team.assign.day" && event === "teamDaySelected") targetId = "";
    if (current === "graph.filter.open" && event === "graphFilterOpened") targetId = tutorialContext.current.teamId;
    if (next === current) return;
    tutorialStepRef.current = next;
    setTutorialStep(next);
    setTutorialTargetId(targetId);
    setTutorialError("");
  };

  const setTutorialStepDirect = (step: TutorialStepId) => {
    tutorialStepRef.current = step;
    setTutorialStep(step);
    setTutorialTargetId("");
    setTutorialError("");
  };

  const stopTutorialSession = () => {
    tutorialRepository.clear();
    setTutorialActive(false);
    setTutorialPending(false);
    setTutorialSessionMode(false);
    setTutorialModal(null);
    setTutorialInviteOpen(false);
    setTutorialStepDirect("create");
    tutorialContext.current = { scheduleId: "", previousName: "", dayId: "", personId: "", assignmentId: "", teamId: "", allocationId: "", teamAssignmentIds: [], graphLinkId: "" };
    setTab(savedView.current.tab);
    setCadastroView(savedView.current.cadastroView);
    setResultMode(savedView.current.resultMode);
    setDate(savedView.current.date);
    setCreationName("");
    restoreFocusAfterTutorial.current = true;
    try { window.history.replaceState({}, "", window.location.href); } catch { /* History can be unavailable in embedded previews. */ }
  };

  const disableAutomaticTutorial = () => {
    try { localStorage.setItem(TUTORIAL_AUTO_OFF_KEY, "1"); } catch { /* The current visit can still dismiss the invitation. */ }
    if (tutorialActive || tutorialPending) stopTutorialSession();
    else setTutorialInviteOpen(false);
  };

  const startTutorial = async () => {
    setTutorialInviteError("");
    try {
      const draftSaved = await controller.gravarRascunhoAgora();
      if (!draftSaved) throw new Error("error.pendingSaveBeforeChange");
      await controller.aguardarSalvamento();
      if (controller.estadoSalvamento === "erro") throw new Error("error.saveChange");
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "error.saveChange";
      setTutorialInviteError(code.startsWith("error.") ? code : "error.saveChange");
      throw cause;
    }
    savedView.current = { tab, cadastroView, resultMode, date };
    tutorialRepository.clear();
    tutorialContext.current = { scheduleId: "", previousName: "", dayId: "", personId: "", assignmentId: "", teamId: "", allocationId: "", teamAssignmentIds: [], graphLinkId: "" };
    setTutorialStepDirect("create");
    setTutorialModal(null);
    setTutorialInviteOpen(false);
    setTutorialActive(false);
    setTab("calendario");
    setCadastroView("individual");
    setResultMode("planilha");
    setDate("");
    setCreationName("");
    setTutorialSessionMode(true);
    setTutorialPending(true);
    try { window.history.pushState({ tutorial: true }, "", window.location.href); } catch { /* Tutorial still works without history integration. */ }
  };

  const openTutorialInvitation = () => { setTutorialInviteError(""); setTutorialInviteOpen(true); };

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 620px)");
    const update = () => setManagerExpanded(!media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 620px)");
    const update = () => setIsMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!transitionReady || carregando || autoInviteChecked.current || tutorialSessionMode) return;
    autoInviteChecked.current = true;
    try { if (localStorage.getItem(TUTORIAL_AUTO_OFF_KEY) !== "1") setTutorialInviteOpen(true); }
    catch { setTutorialInviteOpen(true); }
  }, [transitionReady, carregando, tutorialSessionMode]);
  useEffect(() => {
    if (!tutorialPending || !tutorialSessionMode || carregando) return;
    setTutorialPending(false);
    setTutorialActive(true);
  }, [tutorialPending, tutorialSessionMode, carregando]);
  useEffect(() => {
    if (!tutorialActive) return;
    const current = tutorialStepRef.current;
    if (current === "rename.open" && isMobile) setTutorialStepDirect("rename.menu");
    else if (current === "rename.menu" && !isMobile) setTutorialStepDirect("rename.open");
    else if (current === "schedule.delete.open" && isMobile) setTutorialStepDirect("schedule.delete.menu");
    else if (current === "schedule.delete.menu" && !isMobile) setTutorialStepDirect("schedule.delete.open");
  }, [isMobile, tutorialActive]);
  useEffect(() => {
    if (tutorialActive || tutorialSessionMode || carregando || !restoreFocusAfterTutorial.current || !transitionReady) return;
    restoreFocusAfterTutorial.current = false;
    if (isMobile && scaleActionsMenuRef.current) scaleActionsMenuRef.current.open = true;
    requestAnimationFrame(() => helpButtonRef.current?.focus({ preventScroll: true }));
  }, [tutorialActive, tutorialSessionMode, carregando, transitionReady, escala?.id, isMobile]);
  useEffect(() => {
    if (!tutorialActive) return;
    const finishOnBack = () => { if (tutorialStepRef.current !== "complete") stopTutorialSession(); };
    const finishOnHide = () => { tutorialRepository.clear(); };
    window.addEventListener("popstate", finishOnBack);
    window.addEventListener("pagehide", finishOnHide);
    return () => { window.removeEventListener("popstate", finishOnBack); window.removeEventListener("pagehide", finishOnHide); };
  }, [tutorialActive, tutorialRepository]);
  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const menu = scaleActionsMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, []);
  useEffect(() => {
    if (!animationDone || carregando) { setTransitionReady(false); return; }
    if (reducedMotion) { setTransitionReady(true); return; }
    const timer = window.setTimeout(() => setTransitionReady(true), 300);
    return () => window.clearTimeout(timer);
  }, [animationDone, carregando, reducedMotion]);
  useEffect(() => {
    if (tab !== "resultado" || !focusResultsOnOpen) return;
    resultsHeadingRef.current?.focus({ preventScroll: true });
    resultsHeadingRef.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    setFocusResultsOnOpen(false);
  }, [tab, focusResultsOnOpen, reducedMotion]);

  useEffect(() => {
    if (!escala) return;
    setJumpMonth(escala.mes); setJumpYear(escala.ano);
    setDate(current => escala.dias.includes(current) ? current : [...escala.dias].sort()[0] ?? "");
  }, [escala?.id]);
  useEffect(() => {
    if (escala?.dias.length && !escala.dias.includes(date)) setDate([...escala.dias].sort()[0]);
    if (!escala?.dias.length) setDate("");
  }, [escala?.dias, date]);

  useEffect(() => {
    if (!tutorialActive) return;
    if (tutorialStep === "people.open" && tab === "cadastro" && document.getElementById("person-name")) moveTutorial("peopleOpened");
    else if (tutorialStep === "team.open" && tab === "cadastro" && cadastroView === "times" && document.querySelector(".team-manager")) moveTutorial("teamTabOpened");
    else if (tutorialStep === "results.open" && tab === "resultado" && document.getElementById("result-mode-panel")) moveTutorial("resultsOpened");
  }, [tutorialActive, tutorialStep, tab, cadastroView]);

  const requestResultMode = (mode: ResultMode) => {
    setResultMode(mode);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!tutorialActive || tab !== "resultado") return;
      if (mode === "planilha" && tutorialStepRef.current === "results.table" && document.querySelector(".spreadsheet-card")) moveTutorial("spreadsheetOpened");
      if (mode === "grafo" && tutorialStepRef.current === "results.graph" && document.querySelector(".graph-layout")) moveTutorial("graphOpened");
    }));
  };

  const updateTeamDraft = (draft: typeof controller.rascunho.timeEditor) => controller.atualizarRascunho({ timeEditor: draft });
  const confirmTutorialTeamMemberAdded = (key: string, index: number) => {
    if (!tutorialActive) return;
    if (index === 0 && tutorialStepRef.current === "team.name") moveTutorial("teamMemberAdded", key);
    else if (index === 1 && tutorialStepRef.current === "team.member2.add") moveTutorial("teamMemberAdded", key);
  };
  const confirmTutorialTeamMemberPerson = (key: string, index: number, name: string, firstName: string) => {
    if (!tutorialActive || !name.trim()) return;
    if (index === 0 && tutorialStepRef.current === "team.member1.person") moveTutorial("teamMemberPersonValid", key);
    else if (index === 1 && tutorialStepRef.current === "team.member2.person" && normalizarNome(name) !== normalizarNome(firstName)) moveTutorial("teamMemberPersonValid", key);
  };
  const confirmTutorialTeamMemberRole = (index: number, role: string) => {
    if (!tutorialActive || !role.trim()) return;
    if ((index === 0 && tutorialStepRef.current === "team.member1.role") || (index === 1 && tutorialStepRef.current === "team.member2.role")) moveTutorial("teamMemberRoleValid");
  };

  const activeAssignments = escala && date ? atribuicoesDoDia(escala, date) : [];
  const hasUnsubmittedDraft = Boolean(controller.rascunho.pessoa || controller.rascunho.cargo || controller.rascunho.dias.length || controller.rascunho.editandoId || controller.rascunho.timeEditor.nome || controller.rascunho.timeEditor.editandoId || controller.rascunho.timeEditor.integrantes.length);
  const defaultScheduleName = (targetYear: number, targetMonth: number) => t("schedule.generatedName", { month: String(targetMonth).padStart(2, "0"), year: targetYear });
  const knownErrors = { "error.loadSchedule": 1, "error.saveDraft": 1, "error.saveChange": 1, "error.openStorage": 1, "error.closeTabs": 1, "error.accessStorage": 1, "error.cancelWrite": 1, "error.finishWrite": 1, "error.updateLast": 1, "error.loadDraft": 1, "error.createSchedule": 1, "error.deleteSchedule": 1, "error.savedButLast": 1, "error.pendingSaveBeforeMonthChange": 1, "error.pendingSaveBeforeDelete": 1, "error.staleSchedule": 1, "error.legacyMustResolve": 1, "error.scheduleAlreadyExists": 1, "error.legacySelection": 1, "error.resolveLegacy": 1, "error.monthChange": 1 };
  const localizedError = (code: string) => t((code in knownErrors ? code : "error.loadSchedule") as TranslationKey);

  const requestOpenMonth = (targetYear: number, targetMonth: number) => {
    if (!escala || (escala.ano === targetYear && escala.mes === targetMonth)) return;
    setJumpMonth(targetMonth); setJumpYear(targetYear);
    setMonthTarget({ year: targetYear, month: targetMonth });
    setMonthDialogStep("choose"); setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError("");
    setMonthModalOpen(true);
  };

  const openMonthDialog = () => {
    if (!escala) return;
    setJumpMonth(escala.mes); setJumpYear(escala.ano);
    setMonthTarget(null); setMonthDialogStep("pick"); setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError("");
    setMonthModalOpen(true);
  };

  const submitMonthDialog = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!escala) return;
    if (escala.ano === jumpYear && escala.mes === jumpMonth) { closeMonthDialog(); return; }
    setMonthTarget({ year: jumpYear, month: jumpMonth });
    setMonthDialogStep("choose"); setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError("");
  };

  const closeMonthDialog = () => {
    if (trocandoMes) return;
    setMonthModalOpen(false);
    setMonthTarget(null); setMonthDialogStep("pick"); setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError("");
    if (escala) { setJumpMonth(escala.mes); setJumpYear(escala.ano); }
  };

  const executeMonthChange = async (mode: ModoTrocaMes) => {
    if (!escala || !monthTarget) return;
    monthChangeMode.current = mode;
    setMonthChangeError("");
    const result = await controller.trocarMes(monthTarget.year, monthTarget.month, mode, defaultScheduleName(monthTarget.year, monthTarget.month));
    if (!result.ok) { setMonthChangeError(result.error ?? "error.monthChange"); return; }
    setTab("calendario");
    closeMonthDialog();
  };

  const retryMonthChange = async () => {
    if (monthChangeError === "error.pendingSaveBeforeMonthChange") {
      const saved = await controller.tentarNovamente();
      if (!saved) return;
    }
    await executeMonthChange(monthChangeMode.current);
  };

  const persistConfirmedChange = async (change: (scale: Escala) => void) => {
    const saved = await controller.gravarRascunhoAgora();
    if (!saved) throw new Error("error.pendingSaveBeforeChange");
    await controller.salvarAlteracao(change);
  };

  const createSchedule = async () => {
    const created = await controller.criarPrimeira(newYear, newMonth, creationName, defaultScheduleName(newYear, newMonth));
    if (!created || !tutorialActive || tutorialStepRef.current !== "create") return;
    const [item] = await tutorialRepository.listar();
    if (!item?.id) { setTutorialError("error.createSchedule"); return; }
    tutorialContext.current.scheduleId = item.id;
    tutorialContext.current.previousName = item.nome;
    moveTutorial("scheduleCreated");
  };

  const persistConfirmedScale = async (change: (scale: Escala) => void): Promise<Escala> => {
    const saved = await controller.gravarRascunhoAgora();
    if (!saved) throw new Error("error.pendingSaveBeforeChange");
    return controller.salvarAlteracao(change);
  };

  const closeScaleActionsMenu = () => { if (scaleActionsMenuRef.current) scaleActionsMenuRef.current.open = false; };
  const renameActiveSchedule = async () => {
    closeScaleActionsMenu();
    if (!escala) return;
    if (tutorialActive && (tutorialStepRef.current === "rename.open" || tutorialStepRef.current === "rename.action")) {
      setTutorialRenameName(escala.nome);
      setTutorialModal("rename");
      moveTutorial("renameOpened");
      return;
    }
    await modal.prompt({ title: t("confirm.renameSchedule"), label: t("welcome.name"), initialValue: escala.nome, validate: value => value.trim() ? undefined : t("modal.required"), onConfirm: value => persistConfirmedChange(scale => { scale.nome = value.trim().replace(/\s+/g, " "); }) });
  };
  const deleteActiveSchedule = async () => {
    closeScaleActionsMenu();
    if (!escala) return;
    if (tutorialActive && (tutorialStepRef.current === "schedule.delete.open" || tutorialStepRef.current === "schedule.delete.action")) {
      setTutorialModal("delete");
      moveTutorial("deleteDialogOpened");
      return;
    }
    await modal.confirm({ title: t("nav.deleteSchedule"), description: t("confirm.deleteSchedule", { name: escala.nome }), tone: "danger", confirmLabel: t("common.delete"), onConfirm: async () => {
      const saved = await controller.gravarRascunhoAgora();
      if (!saved) throw new Error("error.pendingSaveBeforeDelete");
      await controller.excluirEscala(escala.id);
    } });
  };

  const saveTutorialRename = async () => {
    if (!escala || tutorialRenameName.trim() === escala.nome.trim() || !tutorialRenameName.trim()) throw new Error("tutorial.renameDifferent");
    const next = await persistConfirmedScale(value => { value.nome = tutorialRenameName.trim().replace(/\s+/g, " "); });
    if (next.id !== tutorialContext.current.scheduleId || next.nome === tutorialContext.current.previousName) throw new Error("error.saveChange");
    setTutorialModal(null);
    moveTutorial("scheduleRenamed");
  };

  const confirmTutorialDelete = async () => {
    if (!escala || escala.id !== tutorialContext.current.scheduleId) throw new Error("error.staleSchedule");
    if (!await controller.gravarRascunhoAgora()) throw new Error("error.pendingSaveBeforeDelete");
    await controller.excluirEscala(escala.id);
    if ((await tutorialRepository.listar()).some(item => item.id === tutorialContext.current.scheduleId)) throw new Error("error.deleteSchedule");
    setTutorialModal(null);
    moveTutorial("scheduleDeleted");
  };

  const toggleDay = async (day: string) => {
    if (!escala) return;
    if (tutorialActive && tutorialStepRef.current === "calendar.day" && !escala.dias.includes(day)) {
      try {
        const next = await controller.salvarAlteracao(value => { value.dias = [...value.dias, day].sort(); });
        if (!next.dias.includes(day)) throw new Error("error.saveChange");
        tutorialContext.current.dayId = day;
        setDate(day);
        moveTutorial("daySelected");
      } catch (cause) { setTutorialError(cause instanceof Error ? cause.message : "error.saveChange"); }
      return;
    }
    if (escala.dias.includes(day)) {
      const preview = structuredClone(escala);
      const impacts = removerDia(preview, day);
      const fullDate = formatDate(day, { day: "numeric", month: "long", year: "numeric" });
      void modal.confirm({ title: t("confirm.removeDayTitle", { date: fullDate }), description: t("confirm.removeDayImpact", { assignments: plural(impacts.atribuicoes, "form.assignmentsCount"), teams: plural(impacts.times, "monthChange.teams"), links: plural(impacts.ligacoes, "confirm.linkRemoval") }), tone: "danger", confirmLabel: t("calendar.removeDayAction"), onConfirm: () => persistConfirmedChange(value => { removerDia(value, day); }) });
    } else alterar(value => { value.dias = [...value.dias, day].sort(); });
  };

  const saveAssignment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavedToast("");
    if (!escala) return;
    const { pessoa, cargo, dias, editandoId } = controller.rascunho;
    const errors = validarAtribuicao(escala, pessoa, cargo, dias, editandoId || undefined);
    const messages: { campo: string; code: TranslationKey }[] = errors.map(item => ({ campo: item.campo, code: item.codigo }));
    if (editandoId && dias.length !== 1) messages.push({ campo: "dias", code: "validation.editOneDay" });
    const map = Object.fromEntries(messages.map(item => [item.campo, item.code]));
    setDraftErrors(map);
    if (messages.length) return;
    if (tutorialActive && tutorialStepRef.current === "assignment.save" && !dias.includes(tutorialContext.current.dayId)) {
      setDraftErrors({ dias: "tutorial.selectExerciseDay" });
      return;
    }
    const created: { id: string; pessoaId: string; cargoId: string; data: string }[] = [];
    const change = (value: Escala) => {
      const pessoaEntity = criarOuObterPessoa(value, pessoa);
      const cargoEntity = criarOuObterCargo(value, cargo);
      if (editandoId) {
        const target = value.atribuicoes.find(item => item.id === editandoId);
        if (!target) return;
        const nextDate = dias[0];
        if (target.data !== nextDate) {
          value.ligacoes = value.ligacoes.filter(link => link.origemAtribuicaoId !== target.id && link.destinoAtribuicaoId !== target.id);
          for (const key of Object.keys(value.posicoesPorData)) value.posicoesPorData[key] = value.posicoesPorData[key].filter(position => position.atribuicaoId !== target.id);
        }
        target.pessoaId = pessoaEntity.id; target.cargoId = cargoEntity.id; target.data = nextDate;
      } else {
        for (const selected of dias) {
          const id = criarId();
          value.atribuicoes.push({ id, pessoaId: pessoaEntity.id, cargoId: cargoEntity.id, data: selected });
          created.push({ id, pessoaId: pessoaEntity.id, cargoId: cargoEntity.id, data: selected });
        }
      }
    };
    if (tutorialActive && tutorialStepRef.current === "assignment.save") {
      try {
        if (!await controller.gravarRascunhoAgora()) throw new Error("error.pendingSaveBeforeChange");
        const saved = await controller.salvarAlteracao(change);
        const assignment = created.map(item => saved.atribuicoes.find(savedItem => savedItem.id === item.id)).find((item): item is Escala["atribuicoes"][number] => Boolean(item && item.data === tutorialContext.current.dayId));
        if (!assignment) throw new Error("error.saveChange");
        tutorialContext.current.personId = assignment.pessoaId;
        tutorialContext.current.assignmentId = assignment.id;
        moveTutorial("assignmentSaved");
      } catch (cause) { setTutorialError(cause instanceof Error ? cause.message : "error.saveChange"); return; }
    } else {
      if (!await controller.gravarRascunhoAgora()) return;
      alterar(change);
    }
    controller.atualizarRascunho({ pessoa: "", cargo: "", dias: [], editandoId: "" });
    setDraftErrors({}); setSavedToast(editandoId ? "form.successUpdated" : "form.successAdded");
  };

  const editAssignment = (assignment: { id: string; pessoa: { nome: string }; cargo: { nome: string }; data: string }) => {
    controller.atualizarRascunho({ pessoa: assignment.pessoa.nome, cargo: assignment.cargo.nome, dias: [assignment.data], editandoId: assignment.id });
    setDraftErrors({}); setCadastroView("individual");
    requestAnimationFrame(() => document.getElementById("person-name")?.focus());
  };

  const deleteAssignment = (assignment: { id: string; pessoa: { nome: string }; cargo: { nome: string } }) => {
    if (!escala) return;
    const connections = escala.ligacoes.filter(link => link.origemAtribuicaoId === assignment.id || link.destinoAtribuicaoId === assignment.id).length;
    const detail = connections ? `\n\n${t("confirm.removeAssignmentLinks", { count: plural(connections, "confirm.linkRemoval") })}` : "";
    void modal.confirm({ title: t("confirm.removeAssignmentTitle", { person: assignment.pessoa.nome }), description: t("confirm.removeAssignment", { person: assignment.pessoa.nome, role: assignment.cargo.nome, detail }), tone: "danger", confirmLabel: t("common.delete"), onConfirm: () => persistConfirmedChange(value => removerAtribuicao(value, assignment.id)) });
  };

  const deletePerson = (personId: string) => {
    if (!escala) return;
    const assignments = escala.atribuicoes.filter(item => item.pessoaId === personId);
    const ids = new Set(assignments.map(item => item.id));
    const connections = escala.ligacoes.filter(link => ids.has(link.origemAtribuicaoId) || ids.has(link.destinoAtribuicaoId)).length;
    const person = escala.pessoas.find(item => item.id === personId);
    const teams = escala.times.filter(time => time.integrantes.some(member => member.pessoaId === personId)).length;
    const description = `${t("confirm.deletePerson", { name: person?.nome ?? "", assignments: plural(assignments.length, "confirm.assignmentRemoval"), connections: connections ? t("confirm.connectionsSuffix", { count: plural(connections, "confirm.linkRemoval") }) : "" })}${teams ? ` ${t("confirm.teamImpactSuffix", { count: plural(teams, "monthChange.teams") })}` : ""}`;
    void modal.confirm({ title: t("form.deletePerson", { name: person?.nome ?? "" }), description, tone: "danger", confirmLabel: t("common.delete"), onConfirm: () => persistConfirmedChange(value => removerPessoaDaEscala(value, personId)) });
  };
  const deleteRole = (roleId: string) => {
    if (!escala) return;
    const assignments = escala.atribuicoes.filter(item => item.cargoId === roleId);
    const ids = new Set(assignments.map(item => item.id));
    const connections = escala.ligacoes.filter(link => ids.has(link.origemAtribuicaoId) || ids.has(link.destinoAtribuicaoId)).length;
    const role = escala.cargos.find(item => item.id === roleId);
    const teams = escala.times.filter(time => time.integrantes.some(member => member.cargoId === roleId)).length;
    const description = `${t("confirm.deleteRole", { name: role?.nome ?? "", assignments: plural(assignments.length, "confirm.assignmentRemoval"), connections: connections ? t("confirm.connectionsSuffix", { count: plural(connections, "confirm.linkRemoval") }) : "" })}${teams ? ` ${t("confirm.teamImpactSuffix", { count: plural(teams, "monthChange.teams") })}` : ""}`;
    void modal.confirm({ title: t("form.deleteRole", { name: role?.nome ?? "" }), description, tone: "danger", confirmLabel: t("common.delete"), onConfirm: () => persistConfirmedChange(value => removerCargoDaEscala(value, roleId)) });
  };
  const renamePerson = async (personId: string) => {
    if (!escala) return;
    const person = escala.pessoas.find(item => item.id === personId);
    if (!person) return;
    await modal.prompt({ title: t("confirm.renamePerson"), label: t("form.personName"), initialValue: person.nome, validate: value => !value.trim() ? t("modal.required") : escala.pessoas.some(item => item.id !== personId && normalizarNome(item.nome) === normalizarNome(value)) ? t("form.personDuplicate") : undefined, onConfirm: value => persistConfirmedChange(scale => { const target = scale.pessoas.find(item => item.id === personId); if (target) target.nome = value.trim().replace(/\s+/g, " "); }) });
  };
  const renameRole = async (roleId: string) => {
    if (!escala) return;
    const role = escala.cargos.find(item => item.id === roleId);
    if (!role) return;
    await modal.prompt({ title: t("confirm.renameRole"), label: t("form.roleName"), initialValue: role.nome, validate: value => !value.trim() ? t("modal.required") : escala.cargos.some(item => item.id !== roleId && normalizarNome(item.nome) === normalizarNome(value)) ? t("form.roleDuplicate") : undefined, onConfirm: value => persistConfirmedChange(scale => { const target = scale.cargos.find(item => item.id === roleId); if (target) target.nome = value.trim().replace(/\s+/g, " "); }) });
  };
  const reorderRole = (roleId: string, delta: number) => alterar(value => {
    const ordered = [...value.cargos].sort((a, b) => a.ordem - b.ordem);
    const index = ordered.findIndex(item => item.id === roleId); const next = index + delta;
    if (next < 0 || next >= ordered.length) return;
    [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
    ordered.forEach((item, order) => { item.ordem = order; });
  });

  const runExport = async (action: () => Promise<void> | void) => {
    if (!escala) return;
    setExporting(true); setExportError("");
    try { await controller.gravarRascunhoAgora(); await controller.aguardarSalvamento(); await action(); }
    catch (cause) { const code = cause instanceof Error ? cause.message : ""; setExportError(code.startsWith("export.") ? code : "export.failed"); }
    finally { setExporting(false); }
  };

  const renderExportOptions = () => {
    if (!escala) return null;
    const activeSchedule = escala;
    return resultMode === "grafo" ? <>
      <button type="button" className="export-button" disabled={exporting || !activeAssignments.length} onClick={() => void runExport(() => exportarPng(graphRef.current, activeSchedule, date))}><Download size={15} />PNG</button>
      <button type="button" className="export-button" disabled={exporting || !activeAssignments.length} onClick={() => void runExport(() => exportarPdfGrafo(graphRef.current, activeSchedule, date, locale))}><FileText size={15} />PDF</button>
    </> : <>
      <button type="button" className="export-button" disabled={exporting || !activeSchedule.dias.length || !activeSchedule.cargos.length} onClick={() => void runExport(() => exportarPngPlanilha(activeSchedule, locale))}><Download size={15} />PNG</button>
      <button type="button" className="export-button" disabled={exporting || !activeSchedule.dias.length || !activeSchedule.cargos.length} onClick={() => void runExport(() => exportarPdfPlanilha(activeSchedule, locale))}><FileText size={15} />PDF</button>
      <button type="button" className="export-button" disabled={exporting || !activeSchedule.dias.length || !activeSchedule.cargos.length} onClick={() => void runExport(() => exportarExcel(activeSchedule, locale))}><FileSpreadsheet size={15} />Excel</button>
    </>;
  };

  const abrirResultados = () => { setFocusResultsOnOpen(true); setTab("resultado"); };

  const renderTutorialOverlays = () => <>
    <AppModal open={tutorialInviteOpen} title={t("tutorial.inviteTitle")} description={t("tutorial.inviteDescription")} beforeCancel={pending => <button type="button" className="button button--secondary tutorial-disable-auto" disabled={pending} onClick={disableAutomaticTutorial}>{t("tutorial.disableAuto")}</button>} actionsClassName="tutorial-invite-actions" confirmLabel={t("tutorial.start")} cancelLabel={t("tutorial.notNow")} error={tutorialInviteError} closeOnBackdrop={false} onConfirm={startTutorial} onCancel={() => { setTutorialInviteOpen(false); setTutorialInviteError(""); }}>
      <div className="tutorial-invitation-copy"><p>{t("tutorial.temporaryNotice")}</p></div>
    </AppModal>
    {tutorialActive && <TutorialGuide step={tutorialStep} targetId={tutorialTargetId || undefined} error={tutorialError} suspended={Boolean(tutorialModal)} onSkip={disableAutomaticTutorial} onFinish={disableAutomaticTutorial} />}
    <AppModal open={tutorialActive && tutorialModal === "rename"} title={t("confirm.renameSchedule")} description={t("tutorial.renameExample")} confirmLabel={t("common.save")} cancelLabel={t("common.cancel")} confirmDisabled={!tutorialRenameName.trim() || tutorialRenameName.trim() === escala?.nome.trim()} onConfirm={saveTutorialRename} onCancel={() => undefined}>
      <label className="app-modal-field"><span>{t("welcome.name")}</span><input data-modal-autofocus data-tutorial-target="schedule-rename-input" autoComplete="off" value={tutorialRenameName} onChange={event => setTutorialRenameName(event.target.value)} /></label>
      <button type="button" className="button button--secondary tutorial-modal-skip" data-tutorial-control onClick={disableAutomaticTutorial}>{t("tutorial.skip")}</button>
    </AppModal>
    <AppModal open={tutorialActive && tutorialModal === "delete"} title={t("nav.deleteSchedule")} description={t("tutorial.temporaryNotice")} tone="danger" confirmLabel={t("common.delete")} cancelLabel={t("common.cancel")} onConfirm={confirmTutorialDelete} onCancel={() => undefined}>
      <p>{escala ? t("confirm.deleteSchedule", { name: escala.nome }) : ""}</p>
      <button type="button" className="button button--secondary tutorial-modal-skip" data-tutorial-control onClick={disableAutomaticTutorial}>{t("tutorial.skip")}</button>
    </AppModal>
  </>;

  if (!animationDone || carregando || !transitionReady) return <Splash onDone={finishAnimation} loading={carregando} reducedMotion={reducedMotion} leaving={animationDone && !carregando && transitionReady === false} skipLabel={t("intro.skip")} loadingLabel={t("intro.loading")} />;

  if (escalas.length > 1) return <><LegacyResolution escalas={escalas} error={erro} onKeep={controller.manterSomente} onHelp={openTutorialInvitation} helpRef={helpButtonRef} />{renderTutorialOverlays()}</>;

  if (!escala) return <><main className="welcome-shell">
    <header className="topbar topbar--welcome"><BrandWithLanguages /><span className="local-label"><span className="status-dot" />{t("welcome.storage")}</span><button ref={helpButtonRef} type="button" className="icon-button top-action" aria-label={t("tutorial.title")} title={t("tutorial.title")} onClick={openTutorialInvitation}><CircleHelp size={17} /></button></header>
    <section className="welcome-card" id="inicio"><div className="welcome-icon"><CalendarDays size={23} /></div><span className="eyebrow">{t("welcome.kicker")}</span><h1>{t("welcome.title")}</h1><p>{t("welcome.description")}</p>
      <div className="new-schedule-fields" data-tutorial-target="schedule-create"><label>{t("welcome.name")}<input value={creationName} onChange={event => setCreationName(event.target.value)} placeholder={defaultScheduleName(newYear, newMonth)} /></label><div className="new-schedule-row"><label>{t("common.month")}<select value={newMonth} onChange={event => setNewMonth(Number(event.target.value))}>{months.map((item, index) => <option value={index + 1} key={item}>{item}</option>)}</select></label><label>{t("common.year")}<input type="number" min="1900" max="2200" value={newYear} onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1900 && value <= 2200) setNewYear(value); }} /></label></div>
        <button className="button button--primary button--full" onClick={() => void createSchedule()} type="button"><Plus size={17} />{t("welcome.create")}</button>
        {erro && <div className="inline-error"><AlertCircle size={16} />{localizedError(erro)}<button type="button" onClick={controller.tentarNovamente}>{t("common.tryAgain")}</button></div>}
      </div>
      <div className="welcome-features"><span><Users size={15} />{t("welcome.features.people")}</span><span><GitBranch size={15} />{t("welcome.features.graph")}</span><span><FileSpreadsheet size={15} />{t("welcome.features.table")}</span></div>
    </section>
    <footer className="welcome-footer">{t("welcome.footer")}</footer>
  </main>{renderTutorialOverlays()}</>;

  const dateOptions = [...escala.dias].sort();
  const onMoveGraph = async (positions: { atribuicaoId: string; x: number; y: number }[], movedId?: string): Promise<boolean | void> => {
    if (!date) return false;
    if (tutorialActive && tutorialStepRef.current !== "graph.move") return false;
    if (tutorialActive && tutorialStepRef.current === "graph.move" && movedId && tutorialContext.current.teamAssignmentIds.includes(movedId) && date === tutorialContext.current.dayId) {
      try {
        const next = await controller.salvarAlteracao(value => { value.posicoesPorData[date] = positions; });
        const savedPosition = next.posicoesPorData[date]?.find(item => item.atribuicaoId === movedId);
        if (!savedPosition || !Number.isFinite(savedPosition.x) || !Number.isFinite(savedPosition.y)) return false;
        moveTutorial("graphMoved");
        return true;
      } catch (cause) { setTutorialError(cause instanceof Error ? cause.message : "error.saveChange"); return false; }
    }
    alterar(value => { value.posicoesPorData[date] = positions; });
  };
  const connectGraph = async (origin: string, destination: string): Promise<boolean | void> => {
    if (!date) return false;
    if (tutorialActive && tutorialStepRef.current !== "graph.link.second") return false;
    if (tutorialActive && tutorialStepRef.current === "graph.link.second") {
      if (!tutorialContext.current.teamAssignmentIds.includes(origin) || !tutorialContext.current.teamAssignmentIds.includes(destination) || origin === destination) return false;
      try {
        let added = false;
        const next = await controller.salvarAlteracao(value => { added = adicionarLigacao(value, date, origin, destination); });
        const link = next.ligacoes.find(item => item.data === date && ((item.origemAtribuicaoId === origin && item.destinoAtribuicaoId === destination) || (item.origemAtribuicaoId === destination && item.destinoAtribuicaoId === origin)));
        if (!added || !link) return false;
        tutorialContext.current.graphLinkId = link.id;
        moveTutorial("graphLinked");
        return true;
      } catch (cause) { setTutorialError(cause instanceof Error ? cause.message : "error.saveChange"); return false; }
    }
    alterar(value => { adicionarLigacao(value, date, origin, destination); });
  };
  const removeGraphConnection = async (id: string): Promise<boolean | void> => {
    if (tutorialActive && tutorialStepRef.current !== "graph.link.remove") return false;
    if (tutorialActive && tutorialStepRef.current === "graph.link.remove") {
      if (id !== tutorialContext.current.graphLinkId) return false;
      try {
        const next = await controller.salvarAlteracao(value => { value.ligacoes = value.ligacoes.filter(item => item.id !== id); });
        if (next.ligacoes.some(item => item.id === id)) return false;
        moveTutorial("graphLinkRemoved");
        return true;
      } catch (cause) { setTutorialError(cause instanceof Error ? cause.message : "error.saveChange"); return false; }
    }
    alterar(value => { value.ligacoes = value.ligacoes.filter(item => item.id !== id); });
  };

  return <div className="app-shell" data-active-tab={tab}>
    <header className="topbar">
      <BrandWithLanguages />
      <div className="topbar-center"><strong className="active-schedule-name">{escala.nome}</strong></div>
      <div className="topbar-actions">
        <span className={`save-state ${estadoSalvamento}`} aria-live="polite">{estadoSalvamento === "salvando" ? <><LoaderCircle className="spin" size={14} />{t("status.saving")}</> : estadoSalvamento === "erro" ? <><AlertCircle size={14} />{t("status.unsaved")}</> : <><Check size={14} />{t("status.saved")}</>}</span>
        {estadoSalvamento === "erro" && <button type="button" className="retry-save" onClick={controller.tentarNovamente}><RotateCcw size={14} />{t("common.tryAgain")}</button>}
        <div className="desktop-schedule-actions">
          <button type="button" className="icon-button top-action" data-tutorial-target="schedule-rename" aria-label={t("nav.renameSchedule")} title={t("nav.renameSchedule")} onClick={renameActiveSchedule}><Pencil size={15} /></button>
          <button type="button" className="icon-button top-action danger-hover" data-tutorial-target="schedule-delete" aria-label={t("nav.deleteSchedule")} title={t("nav.deleteSchedule")} onClick={deleteActiveSchedule}><Trash2 size={15} /></button>
          <button ref={!isMobile ? helpButtonRef : undefined} type="button" className="icon-button top-action" aria-label={t("tutorial.title")} title={t("tutorial.title")} onClick={openTutorialInvitation}><CircleHelp size={16} /></button>
        </div>
        <details className="scale-actions-menu" ref={scaleActionsMenuRef} data-tutorial-target="scale-actions-menu" onToggle={event => {
          if (!event.currentTarget.open || !tutorialActive) return;
          if (tutorialStepRef.current === "rename.menu") moveTutorial("renameMenuOpened");
          if (tutorialStepRef.current === "schedule.delete.menu") moveTutorial("deleteMenuOpened");
        }}>
          <summary aria-label={t("nav.options")} title={t("nav.options")}><MoreHorizontal size={20} /></summary>
          <div className="scale-actions-list" aria-label={t("nav.options")}>
            <button type="button" data-tutorial-target="schedule-rename-menu-item" onClick={renameActiveSchedule}><Pencil size={16} />{t("nav.renameSchedule")}</button>
            <button type="button" data-tutorial-target="schedule-delete-menu-item" className="danger-hover" onClick={deleteActiveSchedule}><Trash2 size={16} />{t("nav.deleteSchedule")}</button>
            <button ref={isMobile ? helpButtonRef : undefined} type="button" onClick={openTutorialInvitation}><CircleHelp size={16} />{t("tutorial.title")}</button>
            {estadoSalvamento === "erro" && <button type="button" onClick={() => { closeScaleActionsMenu(); void controller.tentarNovamente(); }}><RotateCcw size={16} />{t("common.tryAgain")}</button>}
          </div>
        </details>
      </div>
    </header>
    {erro && <div className="global-error" role="alert"><AlertCircle size={16} /><span>{localizedError(erro)}</span>{estadoSalvamento === "erro" && <button type="button" onClick={controller.tentarNovamente}><RotateCcw size={14} />{t("common.tryAgain")}</button>}</div>}
    <main className="workspace">
      <div className={`page-heading ${tab === "calendario" ? "calendar-page-heading" : ""}`}><div><span className="eyebrow">{t("welcome.eyebrow")}</span><h1>{escala.nome}</h1><p className="page-subtitle">{t("welcome.subtitle")}</p></div></div>
      <nav className="main-tabs" aria-label={t("nav.steps")}>{([{ key: "calendario", label: t("nav.calendar"), icon: CalendarDays }, { key: "cadastro", label: t("nav.peopleRoles"), icon: Users }, { key: "resultado", label: t("nav.results"), icon: GitBranch }] as const).map((item, index) => <button type="button" key={item.key} data-tutorial-target={item.key === "resultado" ? "results-tab" : undefined} className={`main-tab ${tab === item.key ? "is-active" : ""}`} aria-current={tab === item.key ? "step" : undefined} onClick={() => setTab(item.key)}><span className="tab-number">{tab === item.key ? <item.icon size={16} /> : `0${index + 1}`}</span>{item.label}<span className="tab-underline" /></button>)}</nav>

      {tab === "calendario" && <section className="stage-layout calendar-stage"><div className="stage-main"><div className="section-intro calendar-section-intro"><div><span className="eyebrow">01</span><h2>{t("calendar.heading")}</h2><p>{t("calendar.description")}</p></div></div>
        <MonthControls activeYear={escala.ano} activeMonth={escala.mes} onNavigate={requestOpenMonth} onOpenPicker={openMonthDialog} />
        <Calendar escala={escala} onToggle={toggleDay} />
        <div className="step-actions"><span className="muted-copy">{escala.dias.length ? "" : t("calendar.continueHint")}</span><button type="button" className="button button--primary" data-tutorial-target="calendar-add-people" onClick={() => setTab("cadastro")}><Plus size={16} />{t("calendar.addPeopleRoles")}<ChevronDown size={15} className="rotate-minus-90" /></button></div>
        <div className="mobile-calendar-summary"><span>{plural(escala.pessoas.length, "form.peopleCount")} · {plural(escala.cargos.length, "form.rolesCount")}</span><details><summary>{t("calendar.details")}</summary><div className="mobile-calendar-details"><p>{t("calendar.detailsHint")}</p></div></details></div>
      </div><aside className="stage-aside"><div className="aside-card aside-card--dark"><span className="aside-kicker">{t("aside.schedule")}</span><div className="aside-big-number">{String(escala.dias.length).padStart(2, "0")}</div><strong>{plural(escala.dias.length, "calendar.selectedCount")}</strong><p>{t("calendar.detailsHint")}</p><div className="aside-rule" /><div className="aside-stat"><span>{t("aside.registeredPeople")}</span><strong>{escala.pessoas.length}</strong></div><div className="aside-stat"><span>{t("aside.registeredRoles")}</span><strong>{escala.cargos.length}</strong></div></div><div className="aside-tip"><Sparkles size={16} /><p><strong>{t("aside.quickTip")}</strong>{t("aside.backAnytime")}</p></div>
      </aside></section>}

      {tab === "cadastro" && <section className="stage-layout registration-layout">
      <div className="stage-main"><div className="section-intro"><div><span className="eyebrow">02</span><h2>{t("form.heading")}</h2><p>{t("form.description")}</p></div><span className="step-count-pill"><Users size={14} />{plural(escala.pessoas.length, "form.peopleCount")}</span></div>
        {!escala.dias.length && <div className="inline-notice"><AlertCircle size={17} /><span>{t("form.selectDaysNotice")}</span><button className="text-button" type="button" onClick={() => setTab("calendario")}>{t("form.goCalendar")}</button></div>}
        <div className="registration-mode-switch" role="tablist" aria-label={t("form.heading")}><button id="registration-tab-individual" type="button" role="tab" aria-controls="registration-panel" aria-selected={cadastroView === "individual"} tabIndex={cadastroView === "individual" ? 0 : -1} className={cadastroView === "individual" ? "is-active" : ""} onKeyDown={navegarTabsComSetas} onClick={() => setCadastroView("individual")}><Users size={15} />{t("form.individualAssignments")}</button><button id="registration-tab-teams" type="button" role="tab" data-tutorial-target="team-tab" aria-controls="registration-panel" aria-selected={cadastroView === "times"} tabIndex={cadastroView === "times" ? 0 : -1} className={cadastroView === "times" ? "is-active" : ""} onKeyDown={navegarTabsComSetas} onClick={() => setCadastroView("times")}><Users size={15} />{t("form.teamModels")}</button></div>
        <div className="registration-editor-content" id="registration-panel" role="tabpanel" aria-labelledby={cadastroView === "individual" ? "registration-tab-individual" : "registration-tab-teams"} tabIndex={0}>
        {cadastroView === "individual" && <>
        <div className="registration-card" data-tutorial-target="assignment-card"><div className="card-topline"><div><div className="card-icon"><Users size={17} /></div><h3>{controller.rascunho.editandoId ? t("form.editAssignment") : t("form.newAssignment")}</h3><p>{t("form.samePersonHint")}</p></div>{controller.rascunho.editandoId && <button className="text-button" type="button" onClick={() => { controller.atualizarRascunho({ pessoa: "", cargo: "", dias: [], editandoId: "" }); setDraftErrors({}); }}>{t("form.cancelEdit")}</button>}</div>
          <form onSubmit={saveAssignment} noValidate><div className="form-grid"><label className="field" htmlFor="person-name"><span>{t("form.personName")} <b>*</b></span><input id="person-name" autoComplete="off" placeholder={t("form.personExample")} value={controller.rascunho.pessoa} aria-invalid={Boolean(draftErrors.pessoa)} aria-describedby={draftErrors.pessoa ? "person-error" : undefined} onBlur={() => void controller.gravarRascunhoAgora()} onChange={event => { controller.atualizarRascunho({ pessoa: event.target.value }); setDraftErrors(current => ({ ...current, pessoa: "" })); setSavedToast(""); }} />{draftErrors.pessoa && <small className="field-error" id="person-error">{t(draftErrors.pessoa as TranslationKey)}</small>}</label>
            <label className="field" htmlFor="role-name"><span>{t("form.roleName")} <b>*</b></span><RoleCombobox value={controller.rascunho.cargo} cargos={escala.cargos.map(role => role.nome)} invalid={Boolean(draftErrors.cargo)} describedBy={["role-help", draftErrors.cargo ? "role-error" : ""].filter(Boolean).join(" ")} onBlur={() => void controller.gravarRascunhoAgora()} onChange={value => { controller.atualizarRascunho({ cargo: value }); setDraftErrors(current => ({ ...current, cargo: "" })); setSavedToast(""); }} /><small id="role-help" className="field-hint">{t("form.roleHint")}</small>{draftErrors.cargo && <small className="field-error" id="role-error">{t(draftErrors.cargo as TranslationKey)}</small>}</label></div>
            <div className="day-picker-header"><div><span className="field-label">{t("form.assignmentDays")} <b>*</b></span><small>{controller.rascunho.editandoId ? t("form.editOneDay") : t("form.chooseDays")}</small></div>{!controller.rascunho.editandoId && <button type="button" className="text-button" onClick={() => { controller.atualizarRascunho({ dias: controller.rascunho.dias.length === escala.dias.length ? [] : [...escala.dias] }); setSavedToast(""); }}>{controller.rascunho.dias.length === escala.dias.length ? t("common.clear") : t("common.selectAll")}</button>}</div>
            {escala.dias.length ? <div className="day-chip-list" role="group" aria-label={t("form.dayPicker")}>{[...escala.dias].sort().map(day => { const checked = controller.rascunho.dias.includes(day); return <label key={day} className={`day-chip ${checked ? "is-checked" : ""}`}><input type="checkbox" checked={checked} onChange={event => { const next = event.target.checked ? [...controller.rascunho.dias, day] : controller.rascunho.dias.filter(item => item !== day); controller.atualizarRascunho({ dias: next }); setDraftErrors(current => ({ ...current, dias: "" })); setSavedToast(""); }} /><span className="chip-check" aria-hidden="true"><Check size={11} /></span>{formatDate(day, { weekday: "short", day: "2-digit", month: "short" })}</label>; })}</div> : <p className="field-helper">{t("form.noDays")}</p>}
            {draftErrors.dias && <small className="field-error">{t(draftErrors.dias as TranslationKey)}</small>}
            {savedToast && <div className="success-note" role="status"><Check size={15} />{t(savedToast as TranslationKey)}</div>}
            <div className="form-footer"><span className="required-note">{t("form.required")}</span><div className="form-footer-actions"><button className="button button--primary" type="submit"><Plus size={16} />{controller.rascunho.editandoId ? t("form.saveChanges") : t("form.add")}</button><button className="button button--secondary" data-tutorial-exclude="true" type="button" onClick={abrirResultados}><GitBranch size={16} />{t("form.viewResults")}</button></div></div>
          </form>
        </div>
        <div className="registration-records-row">
          <div className="aside-card aside-card--soft"><span className="aside-kicker">{t("aside.assignments")}</span><div className="aside-big-number aside-big-number--dark">{String(escala.atribuicoes.length).padStart(2, "0")}</div><strong>{t("aside.monthAssignments")}</strong><p>{t("aside.multiRole")}</p><div className="aside-rule" /><div className="aside-stat"><span>{t("aside.selectedDays")}</span><strong>{escala.dias.length}</strong></div><div className="aside-stat"><span>{t("aside.differentRoles")}</span><strong>{escala.cargos.length}</strong></div></div>
        <div className="people-manager">
          <button type="button" className="mobile-manager-toggle" aria-expanded={managerExpanded} aria-controls="manager-content" onClick={() => setManagerExpanded(value => !value)}><span><strong>{t("nav.peopleRoles")}</strong><small>{plural(escala.pessoas.length, "form.peopleCount")} · {plural(escala.cargos.length, "form.rolesCount")}</small></span><ChevronDown size={18} className={managerExpanded ? "is-rotated" : ""} /></button>
          <div className="manager-content" id="manager-content" hidden={!managerExpanded}>
            <div className="section-subheading"><div><span className="eyebrow">{t("form.records")}</span><h3>{t("nav.peopleRoles")}</h3></div><span className="muted-copy">{t("form.groupedNames")}</span></div>
            <div className="manager-columns"><div className="manager-card"><div className="manager-card-header"><Users size={16} /><strong>{t("form.people")}</strong><span>{escala.pessoas.length}</span></div>{escala.pessoas.length ? <ul>{escala.pessoas.map(person => { const count = escala.atribuicoes.filter(item => item.pessoaId === person.id).length; return <li key={person.id}><span><strong>{person.nome}</strong><small>{plural(count, "form.assignmentsCount")}</small></span><div><button type="button" className="icon-button icon-button--tiny" aria-label={t("form.renamePerson", { name: person.nome })} onClick={() => renamePerson(person.id)}><Pencil size={13} /></button><button type="button" className="icon-button icon-button--tiny danger-hover" aria-label={t("form.deletePerson", { name: person.nome })} onClick={() => deletePerson(person.id)}><Trash2 size={13} /></button></div></li>; })}</ul> : <p className="manager-empty">{t("form.peopleEmpty")}</p>}</div>
            <div className="manager-card"><div className="manager-card-header"><LayoutGrid size={16} /><strong>{t("form.roles")}</strong><span>{escala.cargos.length}</span></div>{escala.cargos.length ? <ul>{[...escala.cargos].sort((a, b) => a.ordem - b.ordem).map((role, index, list) => { const count = escala.atribuicoes.filter(item => item.cargoId === role.id).length; return <li key={role.id}><span><strong>{role.nome}</strong><small>{plural(count, "form.assignmentsCount")}</small></span><div><button type="button" className="icon-button icon-button--tiny" aria-label={t("form.moveRoleUp", { name: role.nome })} disabled={index === 0} onClick={() => reorderRole(role.id, -1)}><ArrowUp size={13} /></button><button type="button" className="icon-button icon-button--tiny" aria-label={t("form.moveRoleDown", { name: role.nome })} disabled={index === list.length - 1} onClick={() => reorderRole(role.id, 1)}><ArrowDown size={13} /></button><button type="button" className="icon-button icon-button--tiny" aria-label={t("form.renameRole", { name: role.nome })} onClick={() => renameRole(role.id)}><Pencil size={13} /></button><button type="button" className="icon-button icon-button--tiny danger-hover" aria-label={t("form.deleteRole", { name: role.nome })} onClick={() => deleteRole(role.id)}><Trash2 size={13} /></button></div></li>; })}</ul> : <p className="manager-empty">{t("form.rolesEmpty")}</p>}</div></div>
          </div>
        </div>
        </div>
        </>}
        {cadastroView === "times" && <TeamManager
          escala={escala}
          draft={controller.rascunho.timeEditor}
          onDraftChange={updateTeamDraft}
          onSave={persistConfirmedScale}
          onMemberAdded={confirmTutorialTeamMemberAdded}
          onMemberPersonCommitted={confirmTutorialTeamMemberPerson}
          onMemberRoleCommitted={confirmTutorialTeamMemberRole}
          onTeamSaved={timeId => { if (tutorialActive && tutorialStepRef.current === "team.save") { tutorialContext.current.teamId = timeId; moveTutorial("teamSaved", timeId); } }}
          onAssignOpened={timeId => { if (tutorialActive && tutorialStepRef.current === "team.assign.open" && timeId === tutorialContext.current.teamId) moveTutorial("teamAssignOpened", timeId); }}
          onAssignmentDaySelected={day => { if (tutorialActive && tutorialStepRef.current === "team.assign.day" && day === tutorialContext.current.dayId) moveTutorial("teamDaySelected", day); }}
          onTeamAssigned={(allocationId, assignmentIds) => { if (tutorialActive && tutorialStepRef.current === "team.assign.save" && assignmentIds.length >= 2) { tutorialContext.current.allocationId = allocationId; tutorialContext.current.teamAssignmentIds = assignmentIds; setDate(tutorialContext.current.dayId); moveTutorial("teamAssigned"); } }}
        />}
        </div>
      </div>
      <AssignmentOverview escala={escala} onEdit={editAssignment} onDelete={deleteAssignment} />
      </section>}

      {tab === "resultado" && <section className="results-section"><div className="results-heading"><div><span className="eyebrow">03</span><h2 id="results-heading" ref={resultsHeadingRef} tabIndex={-1}>{t("results.heading")}</h2><p>{t("results.description")}</p></div><div className="results-heading-actions"><div className="result-mode-switch" role="tablist" aria-label={t("results.view")}><button id="result-tab-graph" type="button" role="tab" data-tutorial-target="results-graph" aria-controls="result-mode-panel" aria-selected={resultMode === "grafo"} tabIndex={resultMode === "grafo" ? 0 : -1} className={resultMode === "grafo" ? "is-active" : ""} onKeyDown={navegarTabsComSetas} onClick={() => requestResultMode("grafo")}><GitBranch size={16} />{t("results.graph")}</button><button id="result-tab-table" type="button" role="tab" data-tutorial-target="results-table" aria-controls="result-mode-panel" aria-selected={resultMode === "planilha"} tabIndex={resultMode === "planilha" ? 0 : -1} className={resultMode === "planilha" ? "is-active" : ""} onKeyDown={navegarTabsComSetas} onClick={() => requestResultMode("planilha")}><Table2 size={16} />{t("results.table")}</button></div><details className="mobile-export-menu"><summary><Download size={17} />{t("results.export")}<ChevronDown size={15} aria-hidden="true" /></summary><div className="mobile-export-options">{renderExportOptions()}</div></details></div></div>
        <div id="result-mode-panel" role="tabpanel" aria-labelledby={resultMode === "grafo" ? "result-tab-graph" : "result-tab-table"} tabIndex={0}>
        <div className={`mobile-result-actions${resultMode === "planilha" ? " mobile-result-actions--table" : ""}`}><div className={`result-controls${resultMode === "planilha" ? " result-controls--table" : ""}`}>{resultMode === "grafo" && <label htmlFor="result-date"><span>{t("results.date")}</span><DateCombobox id="result-date" label={t("results.date")} placeholder={t("results.chooseDays")} value={date} disabled={!dateOptions.length} options={dateOptions.map(day => ({ value: day, label: formatDate(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), weekday: formatDate(day, { weekday: "long" }), details: formatDate(day, { day: "numeric", month: "long", year: "numeric" }) }))} onChange={setDate} /></label>}<div className="export-actions desktop-export-actions"><span>{resultMode === "grafo" ? t("results.exportGraph") : t("results.exportTable")}</span>{renderExportOptions()}</div></div></div>
        {exportError && <div className="inline-error export-error" role="alert"><AlertCircle size={15} />{t(exportError as TranslationKey)}</div>}
        {resultMode === "grafo" ? <GraphView escala={escala} data={date} captureRef={graphRef} onMove={onMoveGraph} onConnect={connectGraph} onRemoveConnection={removeGraphConnection} onZoomChange={direction => { if (tutorialActive && ((tutorialStepRef.current === "graph.zoom.in" && direction === "in") || (tutorialStepRef.current === "graph.zoom.out" && direction === "out"))) moveTutorial(direction === "in" ? "graphZoomIn" : "graphZoomOut"); }} onFilterOpen={() => { if (tutorialActive && tutorialStepRef.current === "graph.filter.open") moveTutorial("graphFilterOpened"); }} onFilterChange={selected => { if (tutorialActive && tutorialStepRef.current === "graph.filter.toggle" && !selected.includes(`team:${tutorialContext.current.teamId}`)) moveTutorial("graphFilterChanged"); }} onSettingsOpen={() => { if (tutorialActive && tutorialStepRef.current === "graph.settings.open") moveTutorial("graphSettingsOpened"); }} onSettingsChange={() => { if (tutorialActive && tutorialStepRef.current === "graph.settings.toggle") moveTutorial("graphSettingsChanged"); }} onLinkStarted={id => { if (tutorialActive && tutorialStepRef.current === "graph.link.first" && tutorialContext.current.teamAssignmentIds.includes(id)) moveTutorial("graphLinkStarted", id); }} /> : <div className="spreadsheet-card"><div className="spreadsheet-title"><div><span className="eyebrow">{monthLabel(escala.ano, escala.mes).toUpperCase()}</span><h3>{escala.nome}</h3></div><span className="spreadsheet-total">{t("results.count", { days: plural(escala.dias.length, "results.days"), roles: plural(escala.cargos.length, "results.roles") })}</span></div><Spreadsheet escala={escala} /></div>}
        </div>
      </section>}
    </main>
    <footer className="app-footer"><span><img src="/brand-mark.svg" className="footer-mark" alt="" aria-hidden="true" />es.calados</span><span>{t("footer.tagline")}</span><span className="footer-credit">{t("footer.credit")} <a href="https://zacsantos.com.br">zacsantos.com.br</a></span><span className="footer-storage">{t("footer.localSaved")}</span></footer>
    <AppModal open={monthModalOpen} title={monthDialogStep === "pick" ? t("calendar.monthDialog") : monthDialogStep === "confirm" ? t("monthChange.empty") : monthTarget ? monthLabel(monthTarget.year, monthTarget.month) : t("monthChange.title")} description={monthDialogStep === "choose" && escala && monthTarget ? t("monthChange.summary", { currentMonth: monthLabel(escala.ano, escala.mes), targetMonth: monthLabel(monthTarget.year, monthTarget.month) }) : monthDialogStep === "confirm" ? t("monthChange.typeConfirm") : undefined} tone={monthDialogStep === "confirm" ? "danger" : monthDialogStep === "choose" ? "warning" : "info"} size="lg" busy={trocandoMes} onCancel={closeMonthDialog}>
      {monthDialogStep === "pick" ? <form className="month-picker-form" onSubmit={submitMonthDialog}>
        <label className="app-modal-field"><span>{t("common.month")}</span><select data-modal-autofocus value={jumpMonth} onChange={event => setJumpMonth(Number(event.target.value))}>{months.map((item, index) => <option key={item} value={index + 1}>{item}</option>)}</select></label>
        <label className="app-modal-field"><span>{t("common.year")}</span><input type="number" min="1900" max="2200" value={jumpYear} onChange={event => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1900 && value <= 2200) setJumpYear(value); }} /></label>
        <div className="month-dialog-actions"><button type="button" className="button button--secondary" onClick={closeMonthDialog}>{t("common.cancel")}</button><button type="submit" className="button button--primary" disabled={Boolean(escala && jumpYear === escala.ano && jumpMonth === escala.mes)}>{t("monthChange.continue")}</button></div>
      </form> : monthTarget && escala ? <div className="month-change-content">
        <div className="month-change-summary">
          {monthDialogStep === "choose" ? <><p>{t("monthChange.copySummary", { people: plural(escala.pessoas.length, "form.peopleCount"), roles: plural(escala.cargos.length, "form.rolesCount") })}</p><ul><li>{plural(quantidadeDeTimes(escala), "monthChange.teams")}</li><li>{plural(escala.dias.length, "calendar.selectedCount")}</li><li>{plural(escala.atribuicoes.length, "form.assignmentsCount")}</li><li>{plural(escala.ligacoes.length, "confirm.linkRemoval")}</li></ul></> : <><p>{t("monthChange.emptyDetails", { name: escala.nome })}</p><ul><li>{plural(escala.pessoas.length, "form.peopleCount")}</li><li>{plural(escala.cargos.length, "form.rolesCount")}</li><li>{plural(quantidadeDeTimes(escala), "monthChange.teams")}</li><li>{plural(escala.dias.length, "calendar.selectedCount")}</li><li>{plural(escala.atribuicoes.length, "form.assignmentsCount")}</li><li>{plural(escala.ligacoes.length, "confirm.linkRemoval")}</li></ul></>}
          {hasUnsubmittedDraft && <p className="month-change-draft"><AlertCircle size={15} />{t("monthChange.draftWillBeLost")}</p>}
        </div>
        {monthChangeError && <div className="inline-error month-change-error" role="alert"><AlertCircle size={15} /><span>{t("monthChange.failure")} {localizedError(monthChangeError)}</span><button type="button" className="text-button" disabled={trocandoMes} onClick={() => void retryMonthChange()}>{t("common.tryAgain")}</button></div>}
        {trocandoMes && <p className="month-change-progress" role="status"><LoaderCircle className="spin" size={17} />{t("monthChange.inProgress")}</p>}
        {monthDialogStep === "choose" ? <div className="month-change-options">
          <button type="button" className="month-change-option" disabled={trocandoMes} onClick={() => void executeMonthChange("copiar")}><span className="month-change-option-icon"><Copy size={18} /></span><span><strong>{t("monthChange.copy")}</strong><small>{t("monthChange.copyHelp")}</small></span><ChevronDown size={16} className="month-change-option-arrow" /></button>
          <button type="button" className="month-change-option month-change-option--danger" disabled={trocandoMes} onClick={() => { monthChangeMode.current = "zerar"; setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError(""); setMonthDialogStep("confirm"); }}><span className="month-change-option-icon"><Trash2 size={18} /></span><span><strong>{t("monthChange.empty")}</strong><small>{t("monthChange.emptyHelp")}</small></span><ChevronDown size={16} className="month-change-option-arrow" /></button>
          <button type="button" className="button button--secondary month-change-cancel" disabled={trocandoMes} onClick={closeMonthDialog}>{t("monthChange.cancel")}</button>
        </div> : <form className="month-change-confirm" onSubmit={event => { event.preventDefault(); if (confirmWordByUser && confirmWord.trim() === "Confirmar") void executeMonthChange("zerar"); }}>
          <label className="month-change-confirm-field"><span>{t("monthChange.confirmWord")}</span><input data-modal-autofocus autoComplete="off" name="month-change-confirm-word" value={confirmWord} onChange={event => { setConfirmWord(event.target.value); setConfirmWordByUser(true); }} /></label>
          <div className="month-dialog-actions month-change-confirm-actions"><button type="button" className="button button--secondary" disabled={trocandoMes} onClick={() => { setMonthDialogStep("choose"); setConfirmWord(""); setConfirmWordByUser(false); setMonthChangeError(""); }}>{t("monthChange.back")}</button><button type="button" className="button button--secondary" disabled={trocandoMes} onClick={closeMonthDialog}>{t("common.cancel")}</button><button type="submit" className="button button--primary button--danger" disabled={trocandoMes || !confirmWordByUser || confirmWord.trim() !== "Confirmar"}>{trocandoMes ? t("monthChange.inProgress") : t("monthChange.deleteAndStart")}</button></div>
        </form>}
      </div> : null}
    </AppModal>
    {renderTutorialOverlays()}
  </div>;
}
