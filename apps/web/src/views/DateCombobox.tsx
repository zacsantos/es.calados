import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";

export interface DateChoice {
  value: string;
  label: string;
  weekday: string;
  details: string;
}

export function DateCombobox({ id, label, placeholder, value, options, disabled = false, onChange }: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  options: DateChoice[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const controlRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = options.findIndex(option => option.value === value);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionsRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${listId}-option-${activeIndex}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listId, open]);

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      if (!controlRef.current?.contains(event.target as Node)) { setOpen(false); setActiveIndex(-1); }
    };
    document.addEventListener("pointerdown", closeIfOutside);
    return () => document.removeEventListener("pointerdown", closeIfOutside);
  }, [open]);

  const choose = (option: DateChoice) => {
    onChange(option.value);
    setOpen(false);
    setActiveIndex(-1);
    buttonRef.current?.focus();
  };

  const move = (direction: 1 | -1) => {
    if (!options.length) return;
    setOpen(true);
    setActiveIndex(current => {
      const start = current >= 0 ? current : selectedIndex;
      return start < 0 ? (direction === 1 ? 0 : options.length - 1) : (start + direction + options.length) % options.length;
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
    else if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); setActiveIndex(-1); }
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) { setOpen(true); setActiveIndex(selectedIndex); }
      else if (options[activeIndex]) choose(options[activeIndex]);
    }
  };

  const selected = options[selectedIndex];

  return <div ref={controlRef} className="suggestion-combobox date-combobox">
    <div className="suggestion-combobox-control date-combobox-control">
      <button ref={buttonRef} id={id} type="button" className="date-combobox-value" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined} disabled={disabled || !options.length} onClick={() => { setOpen(current => { const next = !current; setActiveIndex(next ? selectedIndex : -1); return next; }); }} onKeyDown={handleKeyDown}>
        <span className="date-combobox-value-text">{selected?.label ?? placeholder}</span>
        <span className="suggestion-combobox-toggle" aria-hidden="true"><ChevronDown size={18} /></span>
      </button>
    </div>
    <div ref={optionsRef} id={listId} className="suggestion-combobox-list date-combobox-list" role="listbox" aria-label={label} hidden={!open}>
      {options.map((option, index) => <div key={option.value} id={`${listId}-option-${index}`} role="option" aria-selected={option.value === value} className={`suggestion-combobox-option ${index === activeIndex ? "is-active" : ""}`} onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
        <span className="suggestion-option-name">{option.weekday}</span>
        <span className="suggestion-option-caption">{option.details}</span>
      </div>)}
    </div>
  </div>;
}
