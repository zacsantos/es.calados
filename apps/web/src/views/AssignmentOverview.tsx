import { Pencil, Trash2 } from "lucide-react";
import { linhasDaEscala, type Escala } from "@escalados/domain";
import { useI18n } from "../i18n";

type AssignmentAction = {
  id: string;
  pessoa: Escala["pessoas"][number];
  cargo: Escala["cargos"][number];
  data: string;
};

export function AssignmentOverview({ escala, onEdit, onDelete }: {
  escala: Escala;
  onEdit: (assignment: AssignmentAction) => void;
  onDelete: (assignment: AssignmentAction) => void;
}) {
  const { t, formatDate } = useI18n();
  const lines = linhasDaEscala(escala).filter(line => !line.vazia).sort((a, b) => a.data.localeCompare(b.data));
  const usedRoles = new Set(escala.atribuicoes.map(item => item.cargoId));
  const roles = [...escala.cargos].filter(role => usedRoles.has(role.id)).sort((a, b) => a.ordem - b.ordem);
  const people = new Map(escala.pessoas.map(person => [person.id, person]));

  return <section className="assignment-panel assignment-overview" aria-labelledby="assignment-overview-title">
    <div className="subhead"><div><span className="eyebrow">{t("form.records")}</span><h3 id="assignment-overview-title">{t("form.assignments")}</h3></div><span className="mini-count">{escala.atribuicoes.length}</span></div>
    {lines.length ? <div className="assignment-overview-scroll" role="region" aria-label={t("form.assignments")} tabIndex={0}>
      <table className="assignment-overview-table">
        <thead><tr><th scope="col">{t("table.date")} · {t("table.team")}</th>{roles.map(role => <th scope="col" key={role.id}>{role.nome}</th>)}</tr></thead>
        <tbody>{lines.map(line => {
          const team = line.timeId ? escala.times.find(item => item.id === line.timeId) : undefined;
          return <tr key={line.id}>
            <th scope="row"><time dateTime={line.data}>{formatDate(line.data, { weekday: "short", day: "2-digit", month: "short" })}</time><span className="overview-team"><span className="team-color-dot" style={{ backgroundColor: team?.cor ?? "#727876" }} aria-hidden="true" />{team?.nome ?? t("team.noTeam")}</span></th>
            {roles.map(role => {
              const assignments = line.atribuicoes.filter(item => item.cargoId === role.id);
              return <td key={role.id}>{assignments.length ? <ul className="overview-cell-list">{assignments.map(item => {
                const person = people.get(item.pessoaId);
                if (!person) return null;
                const assignment = { id: item.id, pessoa: person, cargo: role, data: item.data };
                const fullDate = formatDate(item.data, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                return <li key={item.id}><span>{person.nome}</span>{!line.escalacaoTimeId && <div className="overview-person-actions"><button type="button" className="icon-button icon-button--tiny" aria-label={t("form.editAssignmentAria", { person: person.nome, role: role.nome, date: fullDate })} onClick={() => onEdit(assignment)}><Pencil size={16} /></button><button type="button" className="icon-button icon-button--tiny danger-hover" aria-label={t("form.deleteAssignmentAria", { person: person.nome, role: role.nome, date: fullDate })} onClick={() => onDelete(assignment)}><Trash2 size={16} /></button></div>}</li>;
              })}</ul> : <span className="cell-empty" aria-label={t("table.emptyCell")}>—</span>}</td>;
            })}
          </tr>;
        })}</tbody>
      </table>
    </div> : <p className="muted-copy assignment-empty">{t("form.assignmentsEmpty")}</p>}
  </section>;
}
