import { useState } from "react";
import { ArrowDown, ArrowUp, CalendarPlus, Check, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { corAleatoriaTime, criarId, excluirModeloTime, escalarTime, normalizarNome, reordenarTime, removerTimeDoDia, salvarModeloTime, type Escala, type Time } from "@escalados/domain";
import type { TeamEditorDraft } from "../controllers/useScheduleController";
import { useI18n, type TranslationKey } from "../i18n";
import { useModal } from "../components/modal/ModalProvider";
import { PersonCombobox, RoleCombobox } from "./RoleCombobox";

interface TeamManagerProps {
  escala: Escala;
  draft: TeamEditorDraft;
  onDraftChange: (draft: TeamEditorDraft) => void;
  onSave: (change: (scale: Escala) => void) => Promise<Escala>;
  onMemberAdded?: (key: string, index: number) => void;
  onMemberPersonCommitted?: (key: string, index: number, name: string, firstName: string) => void;
  onMemberRoleCommitted?: (index: number, role: string) => void;
  onTeamSaved?: (timeId: string) => void;
  onAssignOpened?: (timeId: string) => void;
  onAssignmentDaySelected?: (day: string) => void;
  onTeamAssigned?: (allocationId: string, assignmentIds: string[]) => void;
}

function teamImpact(escala: Escala, time: Time) {
  const escalacoes = escala.escalacoesTime.filter(item => item.timeId === time.id);
  const idsEscalacoes = new Set(escalacoes.map(item => item.id));
  const assignments = escala.atribuicoes.filter(item => item.escalacaoTimeId && idsEscalacoes.has(item.escalacaoTimeId));
  const ids = new Set(assignments.map(item => item.id));
  return { days: escalacoes.length, assignments: assignments.length, links: escala.ligacoes.filter(item => ids.has(item.origemAtribuicaoId) || ids.has(item.destinoAtribuicaoId)).length };
}

function submission(escala: Escala, draft: TeamEditorDraft) {
  const preview = structuredClone(escala);
  const result = salvarModeloTime(preview, draft.editandoId || undefined, draft.nome, draft.integrantes.map(({ pessoa, cargo }) => ({ pessoa, cargo })), draft.cor);
  return { result, preview };
}

export function TeamManager({ escala, draft, onDraftChange, onSave, onMemberAdded, onMemberPersonCommitted, onMemberRoleCommitted, onTeamSaved, onAssignOpened, onAssignmentDaySelected, onTeamAssigned }: TeamManagerProps) {
  const { t, plural, formatDate, locale } = useI18n();
  const modal = useModal();
  const [error, setError] = useState("");
  const [assignmentTimeId, setAssignmentTimeId] = useState("");
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const people = escala.pessoas.map(person => person.nome);
  const roles = [...escala.cargos].sort((a, b) => a.ordem - b.ordem).map(role => role.nome);
  const orderedTimes = [...escala.times].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, locale));
  const teamNameValid = Boolean(draft.nome.trim()) && !escala.times.some(item => normalizarNome(item.nome) === normalizarNome(draft.nome));
  const firstMember = draft.integrantes[0];
  const secondMember = draft.integrantes[1];
  const secondMemberIsDistinct = Boolean(secondMember?.pessoa.trim()) && normalizarNome(secondMember.pessoa) !== normalizarNome(firstMember?.pessoa ?? "");
  const member1RoleValid = Boolean(firstMember?.pessoa.trim() && firstMember.cargo.trim());
  const member2RoleValid = Boolean(secondMemberIsDistinct && secondMember?.cargo.trim());
  const addMemberAllowedWhen = draft.integrantes.length === 0 && teamNameValid
    ? "team.name"
    : draft.integrantes.length === 1 && teamNameValid && member1RoleValid
      ? "team.member1.role"
      : undefined;

  const changeDraft = (patch: Partial<TeamEditorDraft>) => onDraftChange({ ...draft, ...patch });
  const newDraft = (): TeamEditorDraft => ({ editandoId: "", nome: "", cor: corAleatoriaTime([...escala.times.map(time => time.cor), draft.cor]), integrantes: [] });
  const edit = (time: Time) => {
    changeDraft({ editandoId: time.id, nome: time.nome, cor: time.cor, integrantes: time.integrantes.map(member => ({ key: member.id, pessoa: escala.pessoas.find(item => item.id === member.pessoaId)?.nome ?? "", cargo: escala.cargos.find(item => item.id === member.cargoId)?.nome ?? "" })) });
    setError("");
    document.getElementById("team-editor-name")?.focus();
  };

  const commit = async (action: (scale: Escala) => void) => onSave(action);

  const submitTeam = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const prepared = submission(escala, draft);
    if (!prepared.result.ok) { setError(prepared.result.error ?? "team.saveFailed"); return; }
    const current = escala.times.find(item => item.id === draft.editandoId);
    const affected = prepared.result.diasAfetados ?? 0;
    const apply = async () => commit(scale => {
      const result = salvarModeloTime(scale, draft.editandoId || undefined, draft.nome, draft.integrantes.map(({ pessoa, cargo }) => ({ pessoa, cargo })), draft.cor);
      if (!result.ok) throw new Error(result.error ?? "team.saveFailed");
    });
    const currentMembers = current?.integrantes.map(member => `${member.pessoaId}:${member.cargoId}`).join("|") ?? "";
    const nextMembers = draft.integrantes.map(member => {
      const personId = escala.pessoas.find(person => normalizarNome(person.nome) === normalizarNome(member.pessoa))?.id ?? `new:${normalizarNome(member.pessoa)}`;
      const roleId = escala.cargos.find(role => normalizarNome(role.nome) === normalizarNome(member.cargo))?.id ?? `new:${normalizarNome(member.cargo)}`;
      return `${personId}:${roleId}`;
    }).join("|");
    const compositionChanged = !current || normalizarNome(current.nome) !== normalizarNome(draft.nome) || currentMembers !== nextMembers;
    setSaving(true);
    try {
      let savedScale: Escala;
      if (current && affected && compositionChanged) {
        const impact = teamImpact(escala, current);
        const accepted = await modal.confirm({ title: t("team.editConfirmTitle", { name: current.nome }), description: t("team.editConfirmDescription", { days: plural(impact.days, "team.daysCount"), assignments: plural(impact.assignments, "form.assignmentsCount"), links: plural(impact.links, "confirm.linkRemoval") }), tone: "warning", confirmLabel: t("team.applyEverywhere"), onConfirm: async () => { await apply(); } });
        if (!accepted) { setSaving(false); return; }
        savedScale = await apply();
      } else savedScale = await apply();
      if (!current) {
        const savedTeam = savedScale.times.find(item => !escala.times.some(previous => previous.id === item.id));
        if (savedTeam) onTeamSaved?.(savedTeam.id);
      }
      onDraftChange(newDraft());
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "team.saveFailed"); }
    finally { setSaving(false); }
  };

  const deleteTeam = async (time: Time) => {
    const impact = teamImpact(escala, time);
    const clone = structuredClone(escala);
    excluirModeloTime(clone, time.id);
    const accepted = await modal.confirm({ title: t("team.deleteConfirmTitle", { name: time.nome }), description: t("team.deleteConfirmDescription", { days: plural(impact.days, "team.daysCount"), assignments: plural(impact.assignments, "form.assignmentsCount"), links: plural(impact.links, "confirm.linkRemoval") }), tone: "danger", confirmLabel: t("team.deleteAction"), onConfirm: async () => { await commit(scale => { excluirModeloTime(scale, time.id); }); } });
    if (accepted && draft.editandoId === time.id) onDraftChange(newDraft());
  };

  const removeFromDay = async (time: Time, allocationId: string, date: string) => {
    const allocation = escala.escalacoesTime.find(item => item.id === allocationId);
    if (!allocation) return;
    const assignments = escala.atribuicoes.filter(item => item.escalacaoTimeId === allocationId);
    const ids = new Set(assignments.map(item => item.id));
    const links = escala.ligacoes.filter(item => ids.has(item.origemAtribuicaoId) || ids.has(item.destinoAtribuicaoId)).length;
    await modal.confirm({ title: t("team.removeDayTitle", { name: time.nome }), description: t("team.removeDayDescription", { date: formatDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), assignments: plural(assignments.length, "form.assignmentsCount"), links: plural(links, "confirm.linkRemoval") }), tone: "danger", confirmLabel: t("team.removeFromDay"), onConfirm: async () => { await commit(scale => { removerTimeDoDia(scale, allocationId); }); } });
  };

  const openAssignment = (time: Time) => {
    setAssignmentTimeId(current => current === time.id ? "" : time.id);
    setSelectedDays([]);
    setError("");
    if (assignmentTimeId !== time.id) onAssignOpened?.(time.id);
  };

  const assignSelected = async (time: Time) => {
    setError("");
    const clone = structuredClone(escala);
    const result = escalarTime(clone, time.id, selectedDays);
    if (!result.ok) { setError(result.error ?? "team.assignFailed"); return; }
    const peopleIds = new Set(time.integrantes.map(member => member.pessoaId));
    const overlaps = escala.atribuicoes.filter(item => item.escalacaoTimeId && selectedDays.includes(item.data) && peopleIds.has(item.pessoaId) && escala.escalacoesTime.some(allocation => allocation.id === item.escalacaoTimeId && allocation.timeId !== time.id));
    const overlapPairs = new Set(overlaps.map(item => `${item.pessoaId}:${item.data}`));
    const apply = async () => commit(scale => {
      const assigned = escalarTime(scale, time.id, selectedDays);
      if (!assigned.ok) throw new Error(assigned.error ?? "team.assignFailed");
    });
    setSaving(true);
    try {
      let savedScale: Escala;
      if (overlapPairs.size) {
        const accepted = await modal.confirm({ title: t("team.overlapTitle"), description: t("team.overlapDescription", { overlaps: plural(overlapPairs.size, "team.overlapsCount") }), tone: "warning", confirmLabel: t("team.assignAnyway"), onConfirm: async () => { await apply(); } });
        if (!accepted) return;
        savedScale = await apply();
      } else savedScale = await apply();
      const allocation = savedScale.escalacoesTime.find(item => item.timeId === time.id && selectedDays.includes(item.data));
      if (allocation) {
        const assignments = savedScale.atribuicoes.filter(item => item.escalacaoTimeId === allocation.id);
        if (assignments.length >= 2) onTeamAssigned?.(allocation.id, assignments.map(item => item.id));
      }
      setAssignmentTimeId(""); setSelectedDays([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "team.assignFailed"); }
    finally { setSaving(false); }
  };

  const reorder = async (timeId: string, direction: -1 | 1) => {
    try { await commit(scale => reordenarTime(scale, timeId, direction)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "error.saveChange"); }
  };

  const displayError = error ? t(error as TranslationKey) : "";
  const currentEditingTime = escala.times.find(item => item.id === assignmentTimeId);

  return <section className="team-manager" aria-labelledby="team-manager-title">
    <div className="section-subheading"><div><span className="eyebrow">{t("team.eyebrow")}</span><h3 id="team-manager-title">{t("team.heading")}</h3></div><span className="mini-count">{escala.times.length}</span></div>
    <p className="team-manager-intro">{t("team.description")}</p>
    <form className="team-editor" onSubmit={event => void submitTeam(event)}>
      <div className="team-editor-heading"><div><span className="eyebrow">{draft.editandoId ? t("team.edit") : t("team.create")}</span><strong>{draft.editandoId ? escala.times.find(item => item.id === draft.editandoId)?.nome : t("team.newTeam")}</strong></div>{draft.editandoId && <button type="button" className="icon-button" aria-label={t("team.cancelEdit")} onClick={() => { onDraftChange(newDraft()); setError(""); }}><X size={16} /></button>}</div>
      <div className="team-identity-fields" data-tutorial-target="team-identity"><label className="field" htmlFor="team-editor-name"><span>{t("team.name")} <b>*</b></span><input id="team-editor-name" autoComplete="off" value={draft.nome} onChange={event => { changeDraft({ nome: event.target.value }); setError(""); }} /></label><label className="team-color-field"><span>{t("team.color")}</span><span className="team-color-control"><input type="color" value={draft.cor} aria-label={t("team.color")} onChange={event => changeDraft({ cor: event.target.value })} /><small>{t("team.colorHelp")}</small></span></label></div>
      <div className="team-member-editor"><div className="team-member-editor-heading"><strong>{t("team.members")}</strong><span>{draft.integrantes.length}</span></div>
        {draft.integrantes.map((member, index) => <div className="team-member-row" key={member.key}>
          <span className="team-member-order">{index + 1}</span>
          <label className="team-member-field"><span>{t("team.person")} <b>*</b></span><PersonCombobox value={member.pessoa} people={people} tutorialTarget="team-member-person" tutorialId={member.key} onChange={pessoa => { const next = draft.integrantes.map(item => item.key === member.key ? { ...item, pessoa } : item); changeDraft({ integrantes: next }); setError(""); }} onSelect={pessoa => onMemberPersonCommitted?.(member.key, index, pessoa, draft.integrantes[0]?.pessoa ?? "")} onBlur={() => onMemberPersonCommitted?.(member.key, index, member.pessoa, draft.integrantes[0]?.pessoa ?? "")} /></label>
          <label className="team-member-field"><span>{t("team.role")} <b>*</b></span><RoleCombobox value={member.cargo} cargos={roles} tutorialTarget="team-member-role" tutorialId={member.key} tutorialAllowedWhen={member.pessoa.trim() && (index === 0 || secondMemberIsDistinct) ? index === 0 ? "team.member1.person" : "team.member2.person" : undefined} onChange={cargo => { const next = draft.integrantes.map(item => item.key === member.key ? { ...item, cargo } : item); changeDraft({ integrantes: next }); setError(""); }} onSelect={cargo => onMemberRoleCommitted?.(index, cargo)} onBlur={() => onMemberRoleCommitted?.(index, member.cargo)} /></label>
          <button type="button" data-tutorial-exclude="true" className="icon-button danger-hover team-member-remove" aria-label={t("team.removeMember", { name: member.pessoa || index + 1 })} onClick={() => changeDraft({ integrantes: draft.integrantes.filter(item => item.key !== member.key) })}><X size={15} /></button>
        </div>)}
        <button type="button" className="button button--secondary team-add-member" data-tutorial-target="team-add-member" data-tutorial-allowed-when={addMemberAllowedWhen} onClick={() => { const key = criarId(); const nextMembers = [...draft.integrantes, { key, pessoa: "", cargo: "" }]; changeDraft({ integrantes: nextMembers }); onMemberAdded?.(key, nextMembers.length - 1); }}><Plus size={15} />{t("team.addMember")}</button>
      </div>
      {displayError && <div className="inline-error" role="alert">{displayError}</div>}
      <div className="team-editor-actions"><button type="submit" className="button button--primary" data-tutorial-target="team-submit" data-tutorial-allowed-when={teamNameValid && draft.integrantes.length === 2 && member1RoleValid && member2RoleValid ? "team.member2.role" : undefined} disabled={saving || !draft.nome.trim() || !draft.integrantes.length}>{saving ? t("monthChange.inProgress") : draft.editandoId ? t("team.saveEdit") : t("team.createAction")}</button>{!draft.editandoId && <button type="button" data-tutorial-exclude="true" className="button button--secondary" onClick={() => onDraftChange(newDraft())}>{t("common.clear")}</button>}</div>
    </form>

    <div className="team-card-list">{orderedTimes.length ? orderedTimes.map((time, index) => {
      const allocations = escala.escalacoesTime.filter(item => item.timeId === time.id).sort((a, b) => a.data.localeCompare(b.data));
      const isAssigning = assignmentTimeId === time.id;
      const alreadyAssigned = new Set(allocations.map(item => item.data));
      const dates = escala.dias.slice().sort();
      return <article className="team-card" key={time.id} style={{ borderLeftWidth: 3, borderLeftColor: time.cor }}>
        <header className="team-card-header"><span className="team-card-icon" style={{ color: time.cor, backgroundColor: `${time.cor}1a` }}><UserRound size={17} /></span><div className="team-card-title"><h4>{time.nome}</h4><small>{plural(time.integrantes.length, "team.membersCount")} · {plural(allocations.length, "team.daysCount")}</small></div><div className="team-card-order"><button type="button" className="icon-button icon-button--tiny" aria-label={t("team.moveUp", { name: time.nome })} disabled={index === 0 || saving} onClick={() => void reorder(time.id, -1)}><ArrowUp size={14} /></button><button type="button" className="icon-button icon-button--tiny" aria-label={t("team.moveDown", { name: time.nome })} disabled={index === orderedTimes.length - 1 || saving} onClick={() => void reorder(time.id, 1)}><ArrowDown size={14} /></button></div></header>
        <details className="team-member-summary"><summary>{t("team.showMembers")}</summary><ul>{time.integrantes.map(member => <li key={member.id}><span>{escala.pessoas.find(person => person.id === member.pessoaId)?.nome ?? ""}</span><small>{escala.cargos.find(role => role.id === member.cargoId)?.nome ?? ""}</small></li>)}</ul></details>
        <div className="team-card-actions"><button type="button" className="button button--secondary" data-tutorial-target="team-assign-open" data-tutorial-id={time.id} onClick={() => openAssignment(time)} disabled={saving}><CalendarPlus size={14} />{t("team.assign")}</button><button type="button" data-tutorial-exclude="true" className="button button--secondary" onClick={() => edit(time)} disabled={saving}><Pencil size={14} />{t("common.edit")}</button><button type="button" data-tutorial-exclude="true" className="button button--secondary team-delete-button" onClick={() => void deleteTeam(time)} disabled={saving}><Trash2 size={14} />{t("common.delete")}</button></div>
        {allocations.length > 0 && <ul className="team-assigned-days">{allocations.map(item => <li key={item.id}><span>{formatDate(item.data, { weekday: "short", day: "2-digit", month: "short" })}</span><button type="button" className="text-button" onClick={() => void removeFromDay(time, item.id, item.data)}>{t("team.removeFromDay")}</button></li>)}</ul>}
        {isAssigning && <section className="team-day-picker"><div className="team-day-picker-heading"><strong>{t("team.chooseDays")}</strong><span>{t("team.daysRemainAvailable")}</span></div>
          {dates.length ? <div className="team-day-options">{dates.map(day => <label key={day} data-tutorial-target={!alreadyAssigned.has(day) ? "team-assignment-day" : undefined} data-tutorial-id={day} className={alreadyAssigned.has(day) ? "is-assigned" : ""}><input type="checkbox" disabled={alreadyAssigned.has(day) || saving} checked={selectedDays.includes(day) || alreadyAssigned.has(day)} onChange={event => { setSelectedDays(current => event.target.checked ? [...current, day].sort() : current.filter(item => item !== day)); if (event.target.checked) onAssignmentDaySelected?.(day); }} /><span>{formatDate(day, { weekday: "short", day: "2-digit", month: "short" })}</span>{alreadyAssigned.has(day) && <small>{t("team.alreadyAssignedShort")}</small>}</label>)}</div> : <p className="muted-copy">{t("team.noCalendarDays")}</p>}
          <div className="team-day-picker-actions"><button type="button" data-tutorial-exclude="true" className="button button--secondary" onClick={() => { setAssignmentTimeId(""); setSelectedDays([]); }}>{t("common.cancel")}</button><button type="button" className="button button--primary" data-tutorial-target="team-assign-save" disabled={!selectedDays.length || saving} onClick={() => void assignSelected(time)}><Check size={15} />{t("team.assignAction")}</button></div>
          {error && <div className="inline-error" role="alert">{displayError}</div>}
        </section>}
      </article>;
    }) : <p className="manager-empty">{t("team.empty")}</p>}</div>
    {currentEditingTime && <span className="sr-only">{currentEditingTime.nome}</span>}
  </section>;
}
