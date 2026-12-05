import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link2, Minus, Move, MousePointer2, Plus, Settings2, Unlink, UsersRound } from "lucide-react";
import { atribuicoesDoDia, type Escala, type PosicaoGrafo } from "@escalados/domain";
import { useI18n, type TranslationKey } from "../i18n";

const W = 1000;
const H = 620;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;
type Point = { x: number; y: number };

function layoutInicial(escala: Escala, data: string): Record<string, Point> {
  const atribuicoes = atribuicoesDoDia(escala, data);
  const cargos = [...escala.cargos].sort((a, b) => a.ordem - b.ordem);
  const byCargo = new Map(cargos.map(cargo => [cargo.id, atribuicoes.filter(a => a.cargoId === cargo.id)]));
  const result: Record<string, Point> = {};
  cargos.forEach((cargo, column) => {
    const group = byCargo.get(cargo.id) ?? [];
    const step = Math.min(92, (H - 100) / Math.max(1, group.length));
    const start = (H - (group.length - 1) * step) / 2;
    const x = cargos.length === 1 ? W / 2 : 170 + column * (W - 340) / (cargos.length - 1);
    group.forEach((item, row) => { result[item.id] = { x, y: Math.max(40, Math.min(H - 40, start + row * step)) }; });
  });
  for (const item of atribuicoes) {
    const saved = escala.posicoesPorData[data]?.find(pos => pos.atribuicaoId === item.id);
    if (saved) result[item.id] = { x: saved.x, y: saved.y };
  }
  return result;
}

function iniciaisPessoa(nome: string): string {
  const normalized = nome.trim();
  if (/^\d+$/.test(normalized)) return normalized.slice(0, 2);
  const words = normalized.split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return Array.from(words[0])[0]?.toLocaleUpperCase() ?? "?";
  return `${Array.from(words[0])[0] ?? ""}${Array.from(words[words.length - 1])[0] ?? ""}`.toLocaleUpperCase();
}

type GraphCallbacks = {
  onZoomChange?: (direction: "in" | "out", value: number) => void;
  onFilterOpen?: () => void;
  onFilterChange?: (selected: string[]) => void;
  onSettingsOpen?: () => void;
  onSettingsChange?: () => void;
  onLinkStarted?: (id: string) => void;
};

export function GraphView({ escala, data, onMove, onConnect, onRemoveConnection, captureRef, onZoomChange, onFilterOpen, onFilterChange, onSettingsOpen, onSettingsChange, onLinkStarted }: { escala: Escala; data: string; onMove: (positions: PosicaoGrafo[], movedId?: string) => void | boolean | Promise<void | boolean>; onConnect: (origin: string, destination: string) => void | boolean | Promise<void | boolean>; onRemoveConnection: (id: string) => void | boolean | Promise<void | boolean>; captureRef?: RefObject<HTMLDivElement | null> } & GraphCallbacks) {
  const { t, formatDate } = useI18n();
  const canvas = useRef<HTMLDivElement>(null);
  const plotViewport = useRef<HTMLDivElement>(null);
  const previousZoom = useRef(1);
  const teamFilterControl = useRef<HTMLDivElement>(null);
  const graphSettingsControl = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; start: Point; moved: boolean } | null>(null);
  const [preview, setPreview] = useState<Record<string, Point> | null>(null);
  const [linkStart, setLinkStart] = useState("");
  const [message, setMessage] = useState("");
  const [teamFilters, setTeamFilters] = useState<string[] | null>(null);
  const [teamFilterOpen, setTeamFilterOpen] = useState(false);
  const [graphSettingsOpen, setGraphSettingsOpen] = useState(false);
  const [hideTeamName, setHideTeamName] = useState(false);
  const [hideRole, setHideRole] = useState(false);
  const [minimalist, setMinimalist] = useState(false);
  const [zoom, setZoom] = useState(1);
  const allNodes = useMemo(() => atribuicoesDoDia(escala, data), [escala, data]);
  const getGroupKey = (assignmentId: string) => escala.atribuicoes.find(item => item.id === assignmentId)?.escalacaoTimeId ?? "none";
  const getTeam = (allocationId?: string) => {
    const allocation = allocationId ? escala.escalacoesTime.find(item => item.id === allocationId) : undefined;
    return allocation ? escala.times.find(item => item.id === allocation.timeId) : undefined;
  };
  const hasNoTeam = allNodes.some(item => !item.escalacaoTimeId);
  const groupOptions = useMemo(() => {
    const presentAllocations = new Set(allNodes.map(item => item.escalacaoTimeId).filter((value): value is string => Boolean(value)));
    const teams = [...escala.times].sort((a, b) => a.ordem - b.ordem).filter(team => escala.escalacoesTime.some(allocation => allocation.timeId === team.id && allocation.data === data && presentAllocations.has(allocation.id))).map(team => ({ value: `team:${team.id}`, name: team.nome, color: team.cor }));
    return [...teams, ...(hasNoTeam ? [{ value: "none", name: t("team.noTeam"), color: "#727876" }] : [])];
  }, [allNodes, escala.times, escala.escalacoesTime, data, hasNoTeam, t]);
  const selectedFilterValues = useMemo(() => new Set(teamFilters ?? groupOptions.map(option => option.value)), [teamFilters, groupOptions]);
  const selectedTeamIds = useMemo(() => new Set([...selectedFilterValues].filter(value => value.startsWith("team:")).map(value => value.slice(5))), [selectedFilterValues]);
  const selectedAllocationIds = useMemo(() => new Set(escala.escalacoesTime.filter(item => item.data === data && selectedTeamIds.has(item.timeId)).map(item => item.id)), [escala.escalacoesTime, selectedTeamIds, data]);
  const nodes = useMemo(() => allNodes.filter(item => item.escalacaoTimeId ? selectedAllocationIds.has(item.escalacaoTimeId) : selectedFilterValues.has("none")), [allNodes, selectedAllocationIds, selectedFilterValues]);
  const positions = useMemo(() => preview ?? layoutInicial(escala, data), [preview, escala, data]);
  const getFilterGroupKey = (assignmentId: string) => {
    const allocationId = getGroupKey(assignmentId);
    if (allocationId === "none") return "none";
    const allocation = escala.escalacoesTime.find(item => item.id === allocationId);
    return allocation ? `team:${allocation.timeId}` : "none";
  };
  const allConnections = escala.ligacoes.filter(link => link.data === data);
  const connections = allConnections.filter(link => {
    const from = getFilterGroupKey(link.origemAtribuicaoId);
    const to = getFilterGroupKey(link.destinoAtribuicaoId);
    return from === to && selectedFilterValues.has(from);
  });

  useEffect(() => { setPreview(null); setLinkStart(""); setTeamFilters(null); setTeamFilterOpen(false); setGraphSettingsOpen(false); setZoom(1); }, [escala.id, data]);
  useLayoutEffect(() => {
    const viewport = plotViewport.current;
    if (!viewport) return;
    const ratio = Math.max(1, zoom) / Math.max(1, previousZoom.current);
    viewport.scrollLeft = (viewport.scrollLeft + viewport.clientWidth / 2) * ratio - viewport.clientWidth / 2;
    viewport.scrollTop = (viewport.scrollTop + viewport.clientHeight / 2) * ratio - viewport.clientHeight / 2;
    previousZoom.current = zoom;
  }, [zoom]);
  useEffect(() => {
    if (!teamFilterOpen && !graphSettingsOpen) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (teamFilterOpen && !teamFilterControl.current?.contains(target)) setTeamFilterOpen(false);
      if (graphSettingsOpen && !graphSettingsControl.current?.contains(target)) setGraphSettingsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { setTeamFilterOpen(false); setGraphSettingsOpen(false); } };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeIfOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [teamFilterOpen, graphSettingsOpen]);
  useEffect(() => {
    if (teamFilters === null) return;
    const available = new Set(groupOptions.map(option => option.value));
    const next = teamFilters.filter(value => available.has(value));
    if (next.length === available.size) setTeamFilters(null);
    else if (next.length !== teamFilters.length) setTeamFilters(next);
  }, [groupOptions, teamFilters]);

  const toggleTeamFilter = (value: string) => {
    const available = groupOptions.map(option => option.value);
    const selected = new Set(teamFilters ?? available);
    if (selected.has(value)) selected.delete(value); else selected.add(value);
    const next = selected.size === available.length ? null : [...selected];
    setTeamFilters(next);
    onFilterChange?.(next ?? available);
    setLinkStart("");
  };

  const changeZoom = (direction: "in" | "out") => {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + (direction === "in" ? ZOOM_STEP : -ZOOM_STEP)));
    if (next === zoom) return;
    setZoom(next);
    onZoomChange?.(direction, next);
  };

  const changeAppearance = (option: "team" | "role" | "minimalist", checked: boolean) => {
    if (option === "team") setHideTeamName(checked);
    else if (option === "role") setHideRole(checked);
    else setMinimalist(checked);
    onSettingsChange?.();
  };

  const selectNode = async (id: string) => {
    if (!linkStart) { setLinkStart(id); onLinkStarted?.(id); setMessage("graph.selectOther"); return; }
    if (linkStart === id) { setLinkStart(""); setMessage("graph.connectionCancelled"); return; }
    if (getGroupKey(linkStart) !== getGroupKey(id)) { setLinkStart(""); setMessage("graph.crossGroupBlocked"); return; }
    if (connections.some(link => (link.origemAtribuicaoId === linkStart && link.destinoAtribuicaoId === id) || (link.origemAtribuicaoId === id && link.destinoAtribuicaoId === linkStart))) {
      setLinkStart(""); setMessage("graph.alreadyConnected"); return;
    }
    const saved = await onConnect(linkStart, id);
    if (saved !== false) { setLinkStart(""); setMessage("graph.connectionCreated"); }
  };

  const pointerDown = (event: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0 || !canvas.current) return;
    const current = positions[id];
    drag.current = { id, x: event.clientX, y: event.clientY, start: current, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const active = drag.current;
    const rect = canvas.current?.getBoundingClientRect();
    if (!active || !rect) return;
    const dx = (event.clientX - active.x) * W / rect.width;
    const dy = (event.clientY - active.y) * H / rect.height;
    if (Math.abs(dx) + Math.abs(dy) > 3) active.moved = true;
    if (!active.moved) return;
    const next = { ...positions, [active.id]: { x: Math.max(85, Math.min(W - 85, active.start.x + dx)), y: Math.max(35, Math.min(H - 35, active.start.y + dy)) } };
    setPreview(next);
  };
  const pointerUp = async () => {
    const active = drag.current;
    if (!active) return;
    if (active.moved && preview) {
      const saved = await onMove(Object.entries(preview).map(([atribuicaoId, point]) => ({ atribuicaoId, ...point })), active.id);
      if (saved !== false) setMessage("graph.positionSaved");
    } else await selectNode(active.id);
    drag.current = null;
  };
  const moveByKeyboard = async (id: string, dx: number, dy: number) => {
    const next = { ...positions, [id]: { x: Math.max(85, Math.min(W - 85, positions[id].x + dx)), y: Math.max(35, Math.min(H - 35, positions[id].y + dy)) } };
    setPreview(next);
    const saved = await onMove(Object.entries(next).map(([atribuicaoId, point]) => ({ atribuicaoId, ...point })), id);
    if (saved !== false) setMessage("graph.positionSaved");
  };

  return <div className="graph-layout">
    <section className="graph-main" aria-label={t("graph.label")}>
      <div className="graph-toolbar"><div className="graph-hint"><MousePointer2 size={16} /><span>{linkStart ? t("graph.selectSecond") : t("graph.hint")}</span></div></div>
      <div className="graph-capture" data-export-width={W} data-export-height={H} ref={element => { if (captureRef) captureRef.current = element; }}>
        <div className="graph-capture-title"><span className="eyebrow">{t("graph.map")}</span><strong>{escala.nome}</strong><span>{data ? formatDate(data, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : t("results.chooseDays")}</span></div>
        {allNodes.length ? <div className="graph-canvas" role="group" aria-label={t("graph.canvasAria")}>
          <div className="graph-canvas-controls" data-export-ignore>
            <div className="graph-zoom-controls" role="group" aria-label={t("graph.zoomControls")}>
              <button type="button" className="graph-zoom-button" data-tutorial-target="graph-zoom-out" aria-label={t("graph.zoomOut")} title={t("graph.zoomOut")} disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom("out")}><Minus size={17} aria-hidden="true" /></button>
              <button type="button" className="graph-zoom-button" data-tutorial-target="graph-zoom-in" aria-label={t("graph.zoomIn")} title={t("graph.zoomIn")} disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom("in")}><Plus size={17} aria-hidden="true" /></button>
            </div>
          {groupOptions.length > 0 && <div ref={teamFilterControl} className="graph-team-filter-controls">
            <button type="button" className="graph-team-filter-toggle" data-tutorial-target="graph-filter-open" aria-label={t("graph.teamFilter")} aria-expanded={teamFilterOpen} aria-controls="graph-team-filter-panel" onClick={() => { setGraphSettingsOpen(false); const opening = !teamFilterOpen; setTeamFilterOpen(opening); if (opening) onFilterOpen?.(); }}><UsersRound size={17} aria-hidden="true" />{teamFilters !== null && <span className="graph-team-filter-count">{teamFilters.length}</span>}</button>
            {teamFilterOpen && <div className="graph-team-filter-panel" id="graph-team-filter-panel" role="group" aria-label={t("graph.teamFilter")}>
              <strong className="graph-team-filter-title">{t("graph.teamFilter")}</strong>
              <label className="graph-team-filter-option is-all"><input type="checkbox" checked={teamFilters === null} onChange={() => { const next = teamFilters === null ? [] : null; setTeamFilters(next); onFilterChange?.(next ?? groupOptions.map(option => option.value)); setLinkStart(""); }} /><span>{t("graph.allTeams")}</span></label>
              {groupOptions.map(option => <label className="graph-team-filter-option" key={option.value} data-tutorial-target="graph-filter-toggle" data-tutorial-id={option.value.startsWith("team:") ? option.value.slice(5) : option.value}><input type="checkbox" checked={selectedFilterValues.has(option.value)} style={{ accentColor: option.color }} onChange={() => toggleTeamFilter(option.value)} /><span className="graph-team-filter-dot" style={{ backgroundColor: option.color }} aria-hidden="true" /><span>{option.name}</span></label>)}
            </div>}
          </div>}
          <div ref={graphSettingsControl} className="graph-settings-controls">
            <button type="button" className="graph-team-filter-toggle graph-settings-toggle" data-tutorial-target="graph-settings-open" aria-label={t("graph.settings")} title={t("graph.settings")} aria-expanded={graphSettingsOpen} aria-controls="graph-settings-panel" onClick={() => { setTeamFilterOpen(false); const opening = !graphSettingsOpen; setGraphSettingsOpen(opening); if (opening) onSettingsOpen?.(); }}><Settings2 size={17} aria-hidden="true" /></button>
            {graphSettingsOpen && <div className="graph-team-filter-panel graph-settings-panel" id="graph-settings-panel" role="group" aria-label={t("graph.settings")}>
              <strong className="graph-team-filter-title">{t("graph.settings")}</strong>
              <label className="graph-setting-option" data-tutorial-target="graph-settings-toggle"><input type="checkbox" checked={hideTeamName} onChange={event => changeAppearance("team", event.target.checked)} /><span>{t("graph.hideTeamName")}</span></label>
              <label className="graph-setting-option"><input type="checkbox" checked={hideRole} onChange={event => changeAppearance("role", event.target.checked)} /><span>{t("graph.hideRole")}</span></label>
              <label className="graph-setting-option"><input type="checkbox" checked={minimalist} onChange={event => changeAppearance("minimalist", event.target.checked)} /><span>{t("graph.minimalistMode")}</span></label>
            </div>}
          </div>
          </div>
          <div className="graph-plot-area" ref={plotViewport}>
            <div className="graph-zoom-space" style={{ width: `${Math.max(1, zoom) * 100}%`, height: `${Math.max(1, zoom) * 100}%` }}>
            <div className="graph-zoom-plane" ref={canvas} data-export-zoom={MIN_ZOOM} style={{ width: `${100 / Math.max(1, zoom)}%`, height: `${100 / Math.max(1, zoom)}%`, transform: `scale(${zoom})` }}>
            {nodes.length ? <>
              <svg className="graph-lines" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label={t("graph.connectionsAria")}>
                {connections.map(connection => {
                  const from = positions[connection.origemAtribuicaoId]; const to = positions[connection.destinoAtribuicaoId];
                   return from && to ? <g key={connection.id} className="connection-line" role="button" tabIndex={0} aria-label={t("graph.removeLink")} onClick={() => onRemoveConnection(connection.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onRemoveConnection(connection.id); } }}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="line-hit" /><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="line-visible" stroke="#8d9595" strokeWidth={2} strokeDasharray="6 5" /><title>{t("graph.removeLink")}</title></g> : null;
                })}
              </svg>
              {nodes.map(item => {
                const point = positions[item.id]; const selected = linkStart === item.id;
                const team = getTeam(item.escalacaoTimeId);
                const nodeColor = team?.cor ?? "#686e6c";
                return <button key={item.id} type="button" data-tutorial-target="graph-node" data-tutorial-id={item.id} className={`graph-node ${selected ? "is-link-start" : ""} ${minimalist ? "is-minimal" : ""}`} style={{ left: `${point.x / W * 100}%`, top: `${point.y / H * 100}%`, borderTopWidth: minimalist ? 2 : undefined, borderRightWidth: minimalist ? 2 : undefined, borderBottomWidth: minimalist ? 2 : undefined, borderLeftWidth: minimalist ? 2 : 3, borderTopColor: minimalist ? nodeColor : undefined, borderRightColor: minimalist ? nodeColor : undefined, borderBottomColor: minimalist ? nodeColor : undefined, borderLeftColor: nodeColor, backgroundColor: minimalist ? `${nodeColor}1a` : undefined }} aria-label={team ? t("graph.nodeAria", { person: item.pessoa.nome, role: item.cargo.nome, team: team.nome }) : t("graph.nodeAriaNoTeam", { person: item.pessoa.nome, role: item.cargo.nome })} aria-pressed={selected} onPointerDown={event => pointerDown(event, item.id)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectNode(item.id); }
                  const delta = event.shiftKey ? 40 : 12;
                  if (event.key === "ArrowLeft") { event.preventDefault(); void moveByKeyboard(item.id, -delta, 0); }
                  if (event.key === "ArrowRight") { event.preventDefault(); void moveByKeyboard(item.id, delta, 0); }
                  if (event.key === "ArrowUp") { event.preventDefault(); void moveByKeyboard(item.id, 0, -delta); }
                  if (event.key === "ArrowDown") { event.preventDefault(); void moveByKeyboard(item.id, 0, delta); }
                }}><span className="node-marker" style={{ borderColor: team?.cor ?? "#686e6c" }} aria-hidden="true" />{!minimalist && team && !hideTeamName && <span className="node-team" style={{ color: team.cor, backgroundColor: `${team.cor}1a` }}>{team.nome}</span>}{minimalist ? <span className="node-initials" style={{ color: team?.cor ?? "#686e6c" }} aria-hidden="true">{iniciaisPessoa(item.pessoa.nome)}</span> : <><span className="node-name">{item.pessoa.nome}</span>{!hideRole && <span className="node-role">{item.cargo.nome}</span>}</>}</button>;
              })}
            </> : <div className="graph-filter-empty">{t("graph.noFilteredAssignments")}</div>}
            </div>
            </div>
          </div>
        </div> : <div className="graph-empty"><span className="empty-orbit"><Link2 size={24} /></span><strong>{t("graph.empty")}</strong><p>{t("graph.emptyHint")}</p></div>}
      </div>
      <p className="sr-only" aria-live="polite">{message ? t(message as TranslationKey) : ""}</p>
    </section>
    <aside className="graph-sidebar" aria-label={t("graph.assignmentList")}>
      <div className="graph-list-section"><div className="subhead"><div><span className="eyebrow">{t("graph.nodes")}</span><h3>{t("form.assignments")}</h3></div><span className="mini-count">{nodes.length}</span></div>
        {nodes.length ? <ul className="graph-node-list">{nodes.map(item => { const team = getTeam(item.escalacaoTimeId); return <li key={item.id}><button className={`graph-list-item ${linkStart === item.id ? "is-link-start" : ""}`} type="button" onClick={() => selectNode(item.id)}><span className="node-marker" style={{ borderColor: team?.cor ?? "#686e6c" }} /><span><strong>{item.pessoa.nome}</strong><small>{item.cargo.nome}{team ? ` · ${team.nome}` : ""}</small></span><Move size={14} aria-hidden="true" /></button></li>; })}</ul> : <p className="muted-copy">{t("graph.noAssignments")}</p>}
      </div>
      <div className="graph-list-section connections-section"><div className="subhead"><div><span className="eyebrow">{t("graph.connections")}</span><h3>{t("graph.links")}</h3></div><span className="mini-count">{connections.length}</span></div>
        {allConnections.length ? <ul className="connection-list">{allConnections.map(link => {
          const first = allNodes.find(item => item.id === link.origemAtribuicaoId); const second = allNodes.find(item => item.id === link.destinoAtribuicaoId);
          return first && second ? <li key={link.id}><span><strong>{first.pessoa.nome}</strong><span className="connection-dash" /> <strong>{second.pessoa.nome}</strong></span><button type="button" data-tutorial-target="graph-link-remove" data-tutorial-id={link.id} className="icon-button icon-button--tiny" aria-label={t("graph.removeLinkBetween", { first: first.pessoa.nome, second: second.pessoa.nome })} onClick={() => void onRemoveConnection(link.id)}><Unlink size={14} /></button></li> : null;
        })}</ul> : <p className="muted-copy">{t("graph.selectToConnect")}</p>}
      </div>
    </aside>
  </div>;
}
