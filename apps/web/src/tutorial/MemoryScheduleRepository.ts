import type { Escala } from "@escalados/domain";
import type { ScheduleRepository } from "../repositories/scheduleRepository";

/** A repository scoped to one tutorial run; it never reads or writes browser storage. */
export class MemoryScheduleRepository implements ScheduleRepository {
  readonly sourceToken = `tutorial-${Math.random().toString(36).slice(2)}`;
  private schedules = new Map<string, Escala>();
  private drafts = new Map<string, string>();
  private last?: string;

  clear(): void { this.schedules.clear(); this.drafts.clear(); this.last = undefined; }

  async listar(): Promise<Escala[]> { return [...this.schedules.values()].map(value => structuredClone(value)); }
  async obter(id: string): Promise<Escala | undefined> { const value = this.schedules.get(id); return value ? structuredClone(value) : undefined; }
  async criarInicial(escala: Escala): Promise<void> {
    if (this.schedules.size) throw new Error("error.scheduleAlreadyExists");
    this.schedules.set(escala.id, structuredClone(escala));
    this.last = escala.id;
  }
  async salvar(escala: Escala): Promise<void> {
    if (!this.schedules.has(escala.id)) throw new Error("error.staleSchedule");
    this.schedules.set(escala.id, structuredClone(escala));
  }
  async trocarMes(atualId: string, novaEscala: Escala): Promise<void> {
    if (!this.schedules.has(atualId)) throw new Error("error.staleSchedule");
    this.schedules.delete(atualId);
    this.schedules.set(novaEscala.id, structuredClone(novaEscala));
    this.last = novaEscala.id;
  }
  async manterSomente(id: string): Promise<void> {
    const value = this.schedules.get(id);
    if (!value) throw new Error("error.legacySelection");
    this.schedules = new Map([[id, value]]);
    this.last = id;
  }
  async excluir(id: string): Promise<void> { this.schedules.delete(id); this.drafts.delete(id); this.last = undefined; }
  async obterRascunho(id: string): Promise<string | undefined> { return this.drafts.get(id); }
  async salvarRascunho(id: string, value: string): Promise<void> {
    if (!this.schedules.has(id)) throw new Error("error.staleSchedule");
    this.drafts.set(id, value);
  }
  async ultimaEscala(): Promise<string | undefined> { return this.last; }
  async marcarUltimaEscala(id: string): Promise<void> {
    if (!this.schedules.has(id)) throw new Error("error.staleSchedule");
    this.last = id;
  }
}
