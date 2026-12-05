import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { dataISO, diaDaSemana, diasNoMes, type Escala } from "@escalados/domain";
import { useI18n } from "../i18n";

export function Calendar({ escala, onToggle, modoCompacto = false }: { escala: Escala; onToggle: (date: string) => void; modoCompacto?: boolean }) {
  const { locale, t, plural, formatDate } = useI18n();
  const weekdays = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(2023, 0, 1 + index)));
  const total = diasNoMes(escala.ano, escala.mes);
  const inicio = diaDaSemana(escala.ano, escala.mes, 1);
  const selected = new Set(escala.dias);
  const dates = Array.from({ length: Math.ceil((inicio + total) / 7) * 7 }, (_, index) => {
    const day = index - inicio + 1;
    return day > 0 && day <= total ? day : null;
  });

  return <section className={`calendar-card ${modoCompacto ? "calendar-card--compact" : ""}`} aria-label={t("calendar.label")}>
    <div className="calendar-heading"><div className="icon-box"><CalendarDays size={18} /></div><div><h2>{t("calendar.heading")}</h2><p>{t("calendar.description")}</p></div></div>
    <p className="calendar-mobile-hint">{t("calendar.mobileHint")}</p>
    <div className="weekdays" aria-hidden="true">{weekdays.map((day, i) => <span key={`${day}-${i}`}>{day}</span>)}</div>
    <div className="calendar-grid">{dates.map((day, index) => day ? (() => {
      const iso = dataISO(escala.ano, escala.mes, day);
      const active = selected.has(iso);
      const selectedSuffix = active ? t("calendar.selectedSuffix") : "";
      return <button key={iso} type="button" className={`day-button ${active ? "is-selected" : ""}`} data-tutorial-target={!active ? "calendar-day" : undefined} data-tutorial-id={iso} aria-pressed={active} aria-label={t("calendar.dayLabel", { date: formatDate(iso, { dateStyle: "full" }), selected: selectedSuffix })} onClick={() => onToggle(iso)}>{day}<span className="day-dot" aria-hidden="true" /></button>;
    })() : <span className="day-empty" key={`empty-${index}`} />)}</div>
    <div className="calendar-legend"><span className="legend-dot" /><span className="calendar-legend-label">{t("calendar.selectedDay")}</span><span className="calendar-count">{plural(escala.dias.length, "calendar.selectedCount")}</span></div>
  </section>;
}

export function MonthControls({ activeYear, activeMonth, onNavigate, onOpenPicker }: { activeYear: number; activeMonth: number; onNavigate: (year: number, month: number) => void; onOpenPicker: () => void }) {
  const { t, monthLabel } = useI18n();
  const activeTitle = monthLabel(activeYear, activeMonth);
  const navigate = (delta: number) => {
    const date = new Date(activeYear, activeMonth - 1 + delta, 1);
    onNavigate(date.getFullYear(), date.getMonth() + 1);
  };
  return <div className="month-controls">
    <div className="desktop-month-controls">
      <button type="button" className="icon-button" aria-label={t("nav.previousMonth")} title={t("nav.previousMonth")} onClick={() => navigate(-1)}><ChevronLeft size={18} /></button>
      <div className="month-title"><strong>{activeTitle}</strong></div>
      <button type="button" className="icon-button" aria-label={t("nav.nextMonth")} title={t("nav.nextMonth")} onClick={() => navigate(1)}><ChevronRight size={18} /></button>
      <button type="button" className="button button--secondary button--small month-open" onClick={onOpenPicker}>{t("nav.changeMonth")}</button>
    </div>
    <div className="mobile-month-controls" role="group" aria-label={t("nav.monthNavigation")}>
      <button type="button" className="icon-button" aria-label={t("nav.previousMonth")} onClick={() => navigate(-1)}><ChevronLeft size={20} /></button>
      <button type="button" className="mobile-month-trigger" aria-label={t("nav.chooseMonth")} onClick={onOpenPicker}>{activeTitle}</button>
      <button type="button" className="icon-button" aria-label={t("nav.nextMonth")} onClick={() => navigate(1)}><ChevronRight size={20} /></button>
    </div>
  </div>;
}
