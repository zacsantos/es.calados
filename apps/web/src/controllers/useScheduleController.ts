import { useCallback, useEffect, useRef, useState } from "react";
import { corAleatoriaTime, criarEscala, criarEscalaParaTroca, type Escala, type ModoTrocaMes } from "@escalados/domain";
import { IndexedDbScheduleRepository, STORAGE_SYNC_CHANNEL, type ScheduleRepository } from "../repositories/scheduleRepository";

export interface FormDraft { pessoa: string; cargo: string; dias: string[]; editandoId: string }
export interface TeamDraftMember { key: string; pessoa: string; cargo: string }
export interface TeamEditorDraft { editandoId: string; nome: string; cor: string; integrantes: TeamDraftMember[] }
export interface ScheduleDraft extends FormDraft { timeEditor: TeamEditorDraft }
export interface MonthChangeResult { ok: boolean; error?: string }
const criarRascunhoTimeVazio = (coresEmUso: string[] = []): TeamEditorDraft => ({ editandoId: "", nome: "", cor: corAleatoriaTime(coresEmUso), integrantes: [] });
const criarRascunhoVazio = (coresEmUso: string[] = []): ScheduleDraft => ({ pessoa: "", cargo: "", dias: [], editandoId: "", timeEditor: criarRascunhoTimeVazio(coresEmUso) });
const lerRascunho = (raw?: string, escala?: Escala): ScheduleDraft => {
  const coresEmUso = escala?.times.map(time => time.cor) ?? [];
  if (!raw) return criarRascunhoVazio(coresEmUso);
  try {
    const parsed = JSON.parse(raw) as Partial<ScheduleDraft>;
    const editor = parsed.timeEditor as Partial<TeamEditorDraft> | undefined;
    const editorInicial = criarRascunhoTimeVazio(coresEmUso);
    const corEdicao = editor?.editandoId ? escala?.times.find(time => time.id === editor.editandoId)?.cor : undefined;
    const timeEditorInicial = { ...editorInicial, cor: corEdicao ?? editorInicial.cor };
    return { ...criarRascunhoVazio(coresEmUso), ...parsed, timeEditor: { ...timeEditorInicial, ...editor, cor: editor?.cor ?? timeEditorInicial.cor, integrantes: Array.isArray(editor?.integrantes) ? editor.integrantes : [] } };
  } catch { return criarRascunhoVazio(coresEmUso); }
};
const defaultRepository = new IndexedDbScheduleRepository();
const errorCode = (cause: unknown, fallback: string) => cause instanceof Error && /^error\.[\w]+$/.test(cause.message) ? cause.message : fallback;

export function useScheduleController(repositoryOverride?: ScheduleRepository) {
  const repo = repositoryOverride ?? defaultRepository;
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [escala, setEscala] = useState<Escala | null>(null);
  const escalaRef = useRef<Escala | null>(null);
  const [rascunho, setRascunho] = useState<ScheduleDraft>(criarRascunhoVazio);
  const rascunhoRef = useRef(rascunho);
  const [carregando, setCarregando] = useState(true);
  const [estadoSalvamento, setEstadoSalvamento] = useState<"salvo" | "salvando" | "erro">("salvo");
  const estadoSalvamentoRef = useRef(estadoSalvamento);
  const [trocandoMes, setTrocandoMes] = useState(false);
  const trocaEmAndamento = useRef(false);
  const [erro, setErro] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveRevision = useRef(0);
  const rascunhosPendentes = useRef(new Map<string, string>());
  const temErroDeSalvamento = () => estadoSalvamentoRef.current === "erro";
  const atualizarEstadoSalvamento = (value: "salvo" | "salvando" | "erro") => {
    estadoSalvamentoRef.current = value;
    setEstadoSalvamento(value);
  };

  const persistirRascunho = useCallback(async (id: string, value: string, force = false): Promise<boolean> => {
    if (trocaEmAndamento.current && !force) return false;
    try {
      await repo.salvarRascunho(id, value);
      rascunhosPendentes.current.delete(id);
      return true;
    } catch (cause) {
      rascunhosPendentes.current.set(id, value);
      atualizarEstadoSalvamento("erro");
      setErro(errorCode(cause, "error.saveDraft"));
      return false;
    }
  }, [repo]);

  const selecionarCarregada = useCallback(async (item: Escala) => {
    escalaRef.current = item;
    setEscala(item);
    const coresEmUso = item.times.map(time => time.cor);
    let next = criarRascunhoVazio(coresEmUso);
    try {
      await repo.marcarUltimaEscala(item.id);
      const raw = rascunhosPendentes.current.get(item.id) ?? await repo.obterRascunho(item.id);
      next = lerRascunho(raw, item);
    } catch (cause) { setErro(errorCode(cause, "error.loadDraft")); }
    rascunhoRef.current = next;
    setRascunho(next);
  }, [repo]);

  const carregarDados = useCallback(async () => {
    setCarregando(true);
    try {
      const lista = await repo.listar();
      setEscalas(lista);
      setErro("");
      atualizarEstadoSalvamento("salvo");
      if (lista.length !== 1) {
        escalaRef.current = null;
        setEscala(null);
        rascunhoRef.current = criarRascunhoVazio();
        setRascunho(criarRascunhoVazio());
        return;
      }
      await selecionarCarregada(lista[0]);
    } catch (cause) { setErro(errorCode(cause, "error.loadSchedule")); }
    finally { setCarregando(false); }
  }, [selecionarCarregada, repo]);

  useEffect(() => { void carregarDados(); }, [carregarDados]);

  useEffect(() => {
    if (!escala || trocaEmAndamento.current) return;
    if (timer.current) clearTimeout(timer.current);
    const value = JSON.stringify(rascunho);
    const id = escala.id;
    timer.current = setTimeout(() => { void persistirRascunho(id, value); }, 350);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [escala?.id, rascunho, persistirRascunho]);

  useEffect(() => {
    const persistir = () => {
      const current = escalaRef.current;
      if (current && !trocaEmAndamento.current) void persistirRascunho(current.id, JSON.stringify(rascunhoRef.current));
    };
    window.addEventListener("pagehide", persistir);
    return () => window.removeEventListener("pagehide", persistir);
  }, [persistirRascunho]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(STORAGE_SYNC_CHANNEL);
    channel.onmessage = event => {
      if (event.data?.type !== "reload" || event.data?.source === repo.sourceToken) return;
      if (timer.current) clearTimeout(timer.current);
      saveRevision.current += 1;
      trocaEmAndamento.current = false;
      setTrocandoMes(false);
      escalaRef.current = null;
      setEscala(null);
      rascunhoRef.current = criarRascunhoVazio();
      setRascunho(criarRascunhoVazio());
      rascunhosPendentes.current.clear();
      void carregarDados();
    };
    return () => channel.close();
  }, [carregarDados, repo]);

  const atualizarRascunho = useCallback((patch: Partial<ScheduleDraft>) => {
    if (trocaEmAndamento.current) return;
    setRascunho(current => {
      const next = { ...current, ...patch };
      rascunhoRef.current = next;
      return next;
    });
  }, []);

  const salvarVersao = useCallback(async (next: Escala) => {
    if (trocaEmAndamento.current || escalaRef.current?.id !== next.id) throw new Error("error.staleSchedule");
    next.atualizadoEm = new Date().toISOString();
    const revision = ++saveRevision.current;
    escalaRef.current = next;
    setEscala(next);
    setEscalas(current => [next, ...current.filter(item => item.id !== next.id)].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)));
    atualizarEstadoSalvamento("salvando");
    const pending = saveQueue.current.catch(() => undefined).then(() => repo.salvar(next));
    saveQueue.current = pending;
    try {
      await pending;
      if (revision === saveRevision.current) {
        atualizarEstadoSalvamento("salvo");
        setErro("");
      }
    } catch (cause) {
      if (revision === saveRevision.current) {
        atualizarEstadoSalvamento("erro");
        setErro(errorCode(cause, "error.saveChange"));
      }
      throw cause;
    }
  }, [repo]);

  const alterar = useCallback((action: (draft: Escala) => void) => {
    const current = escalaRef.current;
    if (!current || trocaEmAndamento.current) return;
    const next = structuredClone(current);
    action(next);
    void salvarVersao(next).catch(() => undefined);
  }, [salvarVersao]);

  const salvarAlteracao = useCallback(async (action: (draft: Escala) => void): Promise<Escala> => {
    const current = escalaRef.current;
    if (!current || trocaEmAndamento.current) throw new Error("error.staleSchedule");
    if (estadoSalvamentoRef.current === "erro" || rascunhosPendentes.current.size) throw new Error("error.pendingSaveBeforeChange");
    await saveQueue.current;
    const base = escalaRef.current;
    if (!base) throw new Error("error.staleSchedule");
    const next = structuredClone(base);
    action(next);
    try {
      await salvarVersao(next);
      return next;
    } catch (cause) {
      if (escalaRef.current === next) {
        escalaRef.current = base;
        setEscala(base);
        setEscalas(items => [base, ...items.filter(item => item.id !== base.id)]);
      }
      throw cause;
    }
  }, [salvarVersao]);

  const criarPrimeira = useCallback(async (ano: number, mes: number, nome?: string, nomePadrao?: string): Promise<boolean> => {
    const item = criarEscala(ano, mes, nome?.trim() || nomePadrao);
    try {
      await repo.criarInicial(item);
      escalaRef.current = item;
      setEscala(item);
      setEscalas([item]);
      rascunhoRef.current = criarRascunhoVazio();
      setRascunho(criarRascunhoVazio());
      atualizarEstadoSalvamento("salvo");
      setErro("");
      return true;
    } catch (cause) {
      const code = errorCode(cause, "error.createSchedule");
      setErro(code);
      if (code === "error.scheduleAlreadyExists" || code === "error.legacyMustResolve") void carregarDados();
      return false;
    }
  }, [carregarDados, repo]);

  const trocarMes = useCallback(async (ano: number, mes: number, modo: ModoTrocaMes, nomePadrao: string): Promise<MonthChangeResult> => {
    const current = escalaRef.current;
    if (!current) return { ok: false, error: "error.staleSchedule" };
    if (current.ano === ano && current.mes === mes) return { ok: true };
    if (trocaEmAndamento.current) return { ok: false, error: "error.monthChange" };
    trocaEmAndamento.current = true;
    setTrocandoMes(true);
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    try {
      if (temErroDeSalvamento() || rascunhosPendentes.current.size) throw new Error("error.pendingSaveBeforeMonthChange");
      await saveQueue.current;
      if (temErroDeSalvamento()) throw new Error("error.pendingSaveBeforeMonthChange");
      const draftSaved = await persistirRascunho(current.id, JSON.stringify(rascunhoRef.current), true);
      if (!draftSaved || rascunhosPendentes.current.size) throw new Error("error.pendingSaveBeforeMonthChange");
      const novaEscala = criarEscalaParaTroca(current, ano, mes, modo, nomePadrao);
      await repo.trocarMes(current.id, novaEscala);
      saveRevision.current += 1;
      escalaRef.current = novaEscala;
      setEscala(novaEscala);
      setEscalas([novaEscala]);
      rascunhosPendentes.current.delete(current.id);
      rascunhoRef.current = criarRascunhoVazio();
      setRascunho(criarRascunhoVazio());
      atualizarEstadoSalvamento("salvo");
      setErro("");
      return { ok: true };
    } catch (cause) {
      const code = errorCode(cause, "error.monthChange");
      setErro(code);
      return { ok: false, error: code };
    } finally {
      trocaEmAndamento.current = false;
      setTrocandoMes(false);
    }
  }, [persistirRascunho]);

  const manterSomente = useCallback(async (id: string) => {
    try {
      await repo.manterSomente(id);
      const kept = await repo.obter(id);
      if (!kept) throw new Error("error.legacySelection");
      escalaRef.current = kept;
      setEscala(kept);
      setEscalas([kept]);
      rascunhosPendentes.current.clear();
      const raw = await repo.obterRascunho(id);
      const draft = lerRascunho(raw, kept);
      rascunhoRef.current = draft;
      setRascunho(draft);
      atualizarEstadoSalvamento("salvo");
      setErro("");
      return true;
    } catch (cause) {
      setErro(errorCode(cause, "error.resolveLegacy"));
      return false;
    }
  }, [repo]);

  const excluirEscala = useCallback(async (id: string) => {
    if (trocaEmAndamento.current) throw new Error("error.staleSchedule");
    try {
      if (estadoSalvamentoRef.current === "erro" || rascunhosPendentes.current.size) throw new Error("error.pendingSaveBeforeDelete");
      await saveQueue.current;
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      await repo.excluir(id);
      rascunhosPendentes.current.delete(id);
      saveRevision.current += 1;
      escalaRef.current = null;
      setEscala(null);
      setEscalas([]);
      rascunhoRef.current = criarRascunhoVazio();
      setRascunho(criarRascunhoVazio());
      atualizarEstadoSalvamento("salvo");
      setErro("");
    } catch (cause) { const code = errorCode(cause, "error.deleteSchedule"); setErro(code); throw new Error(code); }
  }, [repo]);

  const renomear = useCallback((nome: string) => {
    if (!nome.trim()) return;
    alterar(item => { item.nome = nome.trim(); });
  }, [alterar]);

  const tentarNovamente = useCallback(async (): Promise<boolean> => {
    const current = escalaRef.current;
    if (!current) { await carregarDados(); return true; }
    for (const [id, value] of rascunhosPendentes.current) {
      if (!await persistirRascunho(id, value, true)) return false;
    }
    if (!await persistirRascunho(current.id, JSON.stringify(rascunhoRef.current), true)) return false;
    try { await salvarVersao(structuredClone(current)); } catch { return false; /* O estado e o erro são atualizados por salvarVersao. */ }
    return estadoSalvamentoRef.current !== "erro";
  }, [carregarDados, persistirRascunho, salvarVersao]);

  const gravarRascunhoAgora = useCallback(async (): Promise<boolean> => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const current = escalaRef.current;
    if (!current) return true;
    return persistirRascunho(current.id, JSON.stringify(rascunhoRef.current));
  }, [persistirRascunho]);

  const aguardarSalvamento = useCallback(() => saveQueue.current, []);

  const prepararAtualizacao = useCallback(async (): Promise<boolean> => {
    if (trocaEmAndamento.current) return false;
    try { await saveQueue.current; } catch { return false; }
    if (estadoSalvamentoRef.current === "erro" || rascunhosPendentes.current.size) return false;
    return await gravarRascunhoAgora() && !trocaEmAndamento.current;
  }, [gravarRascunhoAgora]);

  return { escalas, escala, rascunho, carregando, estadoSalvamento, trocandoMes, erro, alterar, salvarAlteracao, atualizarRascunho, criarPrimeira, trocarMes, manterSomente, excluirEscala, renomear, tentarNovamente, gravarRascunhoAgora, aguardarSalvamento, prepararAtualizacao };
}
