import { linhasDaEscala, type Escala, type LinhaEscala } from "@escalados/domain";
import { useI18n } from "../i18n";

function TeamRow({ escala, line, first, rowSpan }: { escala: Escala; line: LinhaEscala; first: boolean; rowSpan: number }) {
  const { t, formatDate } = useI18n();
  const cargos = [...escala.cargos].sort((a, b) => a.ordem - b.ordem);
  const time = line.timeId ? escala.times.find(item => item.id === line.timeId) : undefined;
  return <tr key={line.id}>
    {first && <th scope="rowgroup" rowSpan={rowSpan}><span className="table-day">{formatDate(line.data, { weekday: "short", day: "2-digit", month: "short" })}</span></th>}
    <th scope="row" className="table-team-cell">{line.vazia ? <span className="cell-empty">—</span> : time ? <span className="table-team-label"><span className="team-color-dot" style={{ backgroundColor: time.cor }} aria-hidden="true" />{time.nome}</span> : null}</th>
    {cargos.map(cargo => {
      const names = line.atribuicoes.filter(item => item.cargoId === cargo.id).map(item => escala.pessoas.find(person => person.id === item.pessoaId)?.nome).filter((name): name is string => Boolean(name));
      return <td key={cargo.id}>{names.length ? <ul className="cell-people">{names.map((name, index) => <li key={`${cargo.id}-${index}`}>{name}</li>)}</ul> : <span className="cell-empty" aria-label={t("table.emptyCell")}>—</span>}</td>;
    })}
  </tr>;
}

export function Spreadsheet({ escala }: { escala: Escala }) {
  const { t } = useI18n();
  const cargos = [...escala.cargos].sort((a, b) => a.ordem - b.ordem);
  const dates = [...escala.dias].sort();
  const lines = linhasDaEscala(escala);
  const byDate = dates.map(date => lines.filter(line => line.data === date));
  return <div className="spreadsheet-scroll"><table className="schedule-table" aria-label={t("table.label", { name: escala.nome })}>
    <thead><tr><th scope="col">{t("table.date")}</th><th scope="col">{t("table.team")}</th>{cargos.map(cargo => <th scope="col" key={cargo.id}>{cargo.nome}</th>)}</tr></thead>
    <tbody>{byDate.map(rows => rows.map((line, index) => <TeamRow key={line.id} escala={escala} line={line} first={index === 0} rowSpan={rows.length} />))}
      {!dates.length && <tr><td className="table-empty" colSpan={Math.max(cargos.length + 2, 2)}>{t("table.noDays")}</td></tr>}
      {dates.length > 0 && !cargos.length && <tr className="sr-only"><td colSpan={2}>{t("table.noRoles")}</td></tr>}
    </tbody>
  </table></div>;
}
