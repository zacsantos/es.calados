import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useI18n } from "../i18n";

interface EntityComboboxProps {
  value: string;
  options: string[];
  placeholder: string;
  listLabel: string;
  existingCaption: string;
  createLabel: (name: string) => string;
  createCaption: string;
  emptyMessage: string;
  showSuggestionsLabel: string;
  closeSuggestionsLabel: string;
  invalid?: boolean;
  describedBy?: string;
  tutorialTarget?: string;
  tutorialId?: string;
  tutorialAllowedWhen?: string;
  onSelect?: (value: string) => void;
  onChange: (value: string) => void;
  onBlur: () => void;
}

type EntityChoice = { type: "existing" | "create"; label: string };

function normalizarBusca(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLocaleLowerCase("pt-BR");
}

function EntityCombobox({ value, options, placeholder, listLabel, existingCaption, createLabel, createCaption, emptyMessage, showSuggestionsLabel, closeSuggestionsLabel, invalid = false, describedBy, tutorialTarget, tutorialId, tutorialAllowedWhen, onSelect, onChange, onBlur }: EntityComboboxProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-options`;
  const inputRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = normalizarBusca(value);
  const choices = useMemo(() => {
    const matching = options.filter(option => !query || normalizarBusca(option).includes(query));
    const exact = options.find(option => normalizarBusca(option) === query);
    const items: EntityChoice[] = matching.map(label => ({ type: "existing", label }));
    if (value.trim() && !exact) items.push({ type: "create", label: value.trim() });
    return items;
  }, [options, query, value]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionsRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${id}-option-${activeIndex}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, id, open]);

  const choose = (choice: EntityChoice) => {
    onChange(choice.label);
    onSelect?.(choice.label);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const move = (direction: 1 | -1) => {
    setOpen(true);
    if (!choices.length) return;
    setActiveIndex(current => current < 0 ? (direction === 1 ? 0 : choices.length - 1) : (current + direction + choices.length) % choices.length);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
    else if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); setActiveIndex(-1); }
    else if (event.key === "Enter" && open && choices.length) {
      event.preventDefault();
      const exact = choices.findIndex(item => item.type === "existing" && normalizarBusca(item.label) === query);
      const firstExisting = choices.findIndex(item => item.type === "existing");
      choose(choices[activeIndex >= 0 ? activeIndex : exact >= 0 ? exact : firstExisting >= 0 ? firstExisting : choices.length - 1]);
    }
  };

  return <div className="suggestion-combobox">
    <div className="suggestion-combobox-control">
      <input ref={inputRef} id={inputId} data-tutorial-target={tutorialTarget} data-tutorial-id={tutorialId} data-tutorial-allowed-when={tutorialAllowedWhen} role="combobox" aria-haspopup="listbox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined} aria-invalid={invalid} aria-describedby={describedBy} autoComplete="off" value={value} placeholder={placeholder} onFocus={() => setOpen(true)} onChange={event => { onChange(event.target.value); setOpen(true); setActiveIndex(-1); }} onBlur={() => { setOpen(false); setActiveIndex(-1); onBlur(); }} onKeyDown={handleKeyDown} />
      <button type="button" className="suggestion-combobox-toggle" aria-label={open ? closeSuggestionsLabel : showSuggestionsLabel} aria-expanded={open} aria-controls={listId} onMouseDown={event => event.preventDefault()} onClick={() => { setOpen(current => !current); setActiveIndex(-1); inputRef.current?.focus(); }}><ChevronDown size={18} aria-hidden="true" /></button>
    </div>
    <div ref={optionsRef} id={listId} className="suggestion-combobox-list" role="listbox" aria-label={listLabel} hidden={!open}>
      {choices.map((choice, index) => <div key={`${choice.type}-${choice.label}`} id={`${id}-option-${index}`} role="option" aria-selected={activeIndex === index} className={`suggestion-combobox-option ${activeIndex === index ? "is-active" : ""}`} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(choice)}>
        {choice.type === "existing" ? <><span className="suggestion-option-name">{choice.label}</span><span className="suggestion-option-caption">{existingCaption}</span></> : <><span className="suggestion-option-create">{createLabel(choice.label)}</span><span className="suggestion-option-caption">{createCaption}</span></>}
      </div>)}
      {!choices.length && <div className="suggestion-combobox-empty" role="option" aria-disabled="true">{emptyMessage}</div>}
    </div>
  </div>;
}

export function RoleCombobox({ value, cargos, invalid = false, describedBy, tutorialTarget, tutorialId, tutorialAllowedWhen, onSelect, onChange, onBlur }: { value: string; cargos: string[]; invalid?: boolean; describedBy?: string; tutorialTarget?: string; tutorialId?: string; tutorialAllowedWhen?: string; onSelect?: (value: string) => void; onChange: (value: string) => void; onBlur: () => void }) {
  const { t } = useI18n();
  return <EntityCombobox value={value} options={cargos} placeholder={t("form.roleExample")} listLabel={t("form.roleHelp")} existingCaption={t("form.roleExisting")} createLabel={name => t("form.roleCreate", { name })} createCaption={t("form.roleCreateOnSave")} emptyMessage={t("form.roleEmpty")} showSuggestionsLabel={t("form.roleShowSuggestions")} closeSuggestionsLabel={t("form.roleCloseSuggestions")} invalid={invalid} describedBy={describedBy} tutorialTarget={tutorialTarget} tutorialId={tutorialId} tutorialAllowedWhen={tutorialAllowedWhen} onSelect={onSelect} onChange={onChange} onBlur={onBlur} />;
}

export function PersonCombobox({ value, people, invalid = false, describedBy, tutorialTarget, tutorialId, tutorialAllowedWhen, onSelect, onChange, onBlur }: { value: string; people: string[]; invalid?: boolean; describedBy?: string; tutorialTarget?: string; tutorialId?: string; tutorialAllowedWhen?: string; onSelect?: (value: string) => void; onChange: (value: string) => void; onBlur: () => void }) {
  const { t } = useI18n();
  return <EntityCombobox value={value} options={people} placeholder={t("form.personExample")} listLabel={t("team.personHelp")} existingCaption={t("team.personExisting")} createLabel={name => t("team.personCreate", { name })} createCaption={t("team.personCreateOnSave")} emptyMessage={t("team.personEmpty")} showSuggestionsLabel={t("team.personShowSuggestions")} closeSuggestionsLabel={t("team.personCloseSuggestions")} invalid={invalid} describedBy={describedBy} tutorialTarget={tutorialTarget} tutorialId={tutorialId} tutorialAllowedWhen={tutorialAllowedWhen} onSelect={onSelect} onChange={onChange} onBlur={onBlur} />;
}
