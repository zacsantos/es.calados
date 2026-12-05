export type Id = string;
export type DataISO = string;

export interface Pessoa { id: Id; nome: string }
export interface Cargo { id: Id; nome: string; ordem: number }
export interface IntegranteTime { id: Id; pessoaId: Id; cargoId: Id; ordem: number }
export interface Time { id: Id; nome: string; ordem: number; cor: string; integrantes: IntegranteTime[] }
export interface EscalacaoTime { id: Id; timeId: Id; data: DataISO }
export interface Atribuicao { id: Id; pessoaId: Id; cargoId: Id; data: DataISO; escalacaoTimeId?: Id; integranteTimeId?: Id }
export interface LigacaoGrafo {
  id: Id;
  data: DataISO;
  origemAtribuicaoId: Id;
  destinoAtribuicaoId: Id;
}
export interface PosicaoGrafo { atribuicaoId: Id; x: number; y: number }
export interface Escala {
  id: Id;
  nome: string;
  ano: number;
  mes: number;
  dias: DataISO[];
  pessoas: Pessoa[];
  cargos: Cargo[];
  times: Time[];
  escalacoesTime: EscalacaoTime[];
  atribuicoes: Atribuicao[];
  ligacoes: LigacaoGrafo[];
  posicoesPorData: Record<DataISO, PosicaoGrafo[]>;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ErroValidacao { campo: string; codigo: "validation.personRequired" | "validation.roleRequired" | "validation.dayRequired" | "validation.duplicate" }
export interface LinhaEscala { id: Id; data: DataISO; escalacaoTimeId?: Id; timeId?: Id; atribuicoes: Atribuicao[]; vazia: boolean }

export const criarId = (): Id => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const normalizarNome = (value: string): string => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
export const nomeExibicao = (value: string): string => value.trim().replace(/\s+/g, " ");
const CORES_TIME = ["#547fbd", "#c56a59", "#5f9369", "#9568a8", "#c48a3c", "#428d8b", "#b95d81", "#6d77b7", "#829343", "#ab7048", "#4d87a3", "#9b765c"];
const corHexValida = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function corAleatoriaTime(coresEmUso: string[] = []): string {
  const usadas = new Set(coresEmUso.map(cor => cor.toLowerCase()));
  const disponiveis = CORES_TIME.filter(cor => !usadas.has(cor));
  const opcoes = disponiveis.length ? disponiveis : CORES_TIME;
  return opcoes[Math.floor(Math.random() * opcoes.length)];
}

export function normalizarEscala(escala: Escala): Escala {
  const coresUsadas: string[] = [];
  const times = (Array.isArray(escala.times) ? escala.times : []).map(time => {
    const cor = corHexValida(time.cor) ? time.cor.toLowerCase() : corAleatoriaTime(coresUsadas);
    coresUsadas.push(cor);
    return { ...time, cor, integrantes: Array.isArray(time.integrantes) ? time.integrantes : [] };
  });
  return { ...escala, times, escalacoesTime: Array.isArray(escala.escalacoesTime) ? escala.escalacoesTime : [], atribuicoes: Array.isArray(escala.atribuicoes) ? escala.atribuicoes : [] };
}

export function dataISO(ano: number, mes: number, dia: number): DataISO {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function formatarData(value: DataISO, options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" }, locale = "pt-BR"): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, options).format(new Date(year, month - 1, day));
}

export function criarEscala(ano: number, mes: number, nome?: string): Escala {
  const agora = new Date().toISOString();
  return {
    id: criarId(), nome: nome?.trim() || `Escala ${String(mes).padStart(2, "0")}/${ano}`,
    ano, mes, dias: [], pessoas: [], cargos: [], times: [], escalacoesTime: [], atribuicoes: [], ligacoes: [],
    posicoesPorData: {}, criadoEm: agora, atualizadoEm: agora,
  };
}

export type ModoTrocaMes = "copiar" | "zerar";

export function criarEscalaParaTroca(atual: Escala, ano: number, mes: number, modo: ModoTrocaMes, nome?: string): Escala {
  const nova = criarEscala(ano, mes, nome);
  if (modo === "zerar") return nova;
  nova.pessoas = atual.pessoas.map(pessoa => ({ id: criarId(), nome: pessoa.nome }));
  nova.cargos = [...atual.cargos]
    .sort((a, b) => a.ordem - b.ordem)
    .map((cargo, ordem) => ({ id: criarId(), nome: cargo.nome, ordem }));
  return nova;
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(ano, mes, 0).getDate();
}

export function diaDaSemana(ano: number, mes: number, dia: number): number {
  return new Date(ano, mes - 1, dia).getDay();
}

export function validarAtribuicao(escala: Escala, pessoa: string, cargo: string, dias: DataISO[], ignorarId?: Id): ErroValidacao[] {
  const erros: ErroValidacao[] = [];
  if (!nomeExibicao(pessoa)) erros.push({ campo: "pessoa", codigo: "validation.personRequired" });
  if (!nomeExibicao(cargo)) erros.push({ campo: "cargo", codigo: "validation.roleRequired" });
  if (!dias.length) erros.push({ campo: "dias", codigo: "validation.dayRequired" });
  const pessoaId = escala.pessoas.find(p => normalizarNome(p.nome) === normalizarNome(pessoa))?.id;
  const cargoId = escala.cargos.find(c => normalizarNome(c.nome) === normalizarNome(cargo))?.id;
  if (pessoaId && cargoId) {
    const duplicado = escala.atribuicoes.some(a => !a.escalacaoTimeId && a.id !== ignorarId && a.pessoaId === pessoaId && a.cargoId === cargoId && dias.includes(a.data));
    if (duplicado) erros.push({ campo: "dias", codigo: "validation.duplicate" });
  }
  return erros;
}

export function criarOuObterPessoa(escala: Escala, nome: string): Pessoa {
  const limpo = nomeExibicao(nome);
  const existente = escala.pessoas.find(p => normalizarNome(p.nome) === normalizarNome(limpo));
  if (existente) return existente;
  const pessoa = { id: criarId(), nome: limpo };
  escala.pessoas.push(pessoa);
  return pessoa;
}

export function criarOuObterCargo(escala: Escala, nome: string): Cargo {
  const limpo = nomeExibicao(nome);
  const existente = escala.cargos.find(c => normalizarNome(c.nome) === normalizarNome(limpo));
  if (existente) return existente;
  const cargo = { id: criarId(), nome: limpo, ordem: escala.cargos.length };
  escala.cargos.push(cargo);
  return cargo;
}

export function removerAtribuicao(escala: Escala, atribuicaoId: Id): void {
  escala.atribuicoes = escala.atribuicoes.filter(a => a.id !== atribuicaoId);
  escala.ligacoes = escala.ligacoes.filter(l => l.origemAtribuicaoId !== atribuicaoId && l.destinoAtribuicaoId !== atribuicaoId);
  for (const data of Object.keys(escala.posicoesPorData)) {
    escala.posicoesPorData[data] = escala.posicoesPorData[data].filter(p => p.atribuicaoId !== atribuicaoId);
  }
}

export function removerDia(escala: Escala, dia: DataISO): { atribuicoes: number; ligacoes: number; times: number } {
  const ids = new Set(escala.atribuicoes.filter(a => a.data === dia).map(a => a.id));
  const ligacoes = escala.ligacoes.filter(l => l.data === dia || ids.has(l.origemAtribuicaoId) || ids.has(l.destinoAtribuicaoId)).length;
  const times = escala.escalacoesTime.filter(item => item.data === dia).length;
  escala.dias = escala.dias.filter(d => d !== dia);
  escala.atribuicoes = escala.atribuicoes.filter(a => a.data !== dia);
  escala.escalacoesTime = escala.escalacoesTime.filter(item => item.data !== dia);
  escala.ligacoes = escala.ligacoes.filter(l => l.data !== dia && !ids.has(l.origemAtribuicaoId) && !ids.has(l.destinoAtribuicaoId));
  delete escala.posicoesPorData[dia];
  return { atribuicoes: ids.size, ligacoes, times };
}

export function adicionarLigacao(escala: Escala, data: DataISO, origemId: Id, destinoId: Id): boolean {
  if (origemId === destinoId) return false;
  const idsDoDia = new Set(escala.atribuicoes.filter(a => a.data === data).map(a => a.id));
  if (!idsDoDia.has(origemId) || !idsDoDia.has(destinoId)) return false;
  const origem = escala.atribuicoes.find(item => item.id === origemId);
  const destino = escala.atribuicoes.find(item => item.id === destinoId);
  if (!origem || !destino || origem.escalacaoTimeId !== destino.escalacaoTimeId) return false;
  const repetida = escala.ligacoes.some(l => l.data === data && ((l.origemAtribuicaoId === origemId && l.destinoAtribuicaoId === destinoId) || (l.origemAtribuicaoId === destinoId && l.destinoAtribuicaoId === origemId)));
  if (repetida) return false;
  escala.ligacoes.push({ id: criarId(), data, origemAtribuicaoId: origemId, destinoAtribuicaoId: destinoId });
  return true;
}

export function validarEscala(escala: Escala): string[] {
  escala = normalizarEscala(escala);
  const problemas: string[] = [];
  const dias = new Set(escala.dias);
  const pessoas = new Set(escala.pessoas.map(p => p.id));
  const cargos = new Set(escala.cargos.map(c => c.id));
  const atribuicoes = new Map(escala.atribuicoes.map(a => [a.id, a]));
  const times = new Map(escala.times.map(time => [time.id, time]));
  const escalacoes = new Map(escala.escalacoesTime.map(item => [item.id, item]));
  const timeData = new Set<string>();
  const nomesTime = new Set<string>();
  const idsIntegrantes = new Set<string>();
  for (const time of escala.times) {
    const nome = normalizarNome(time.nome);
    if (!nome || nomesTime.has(nome)) problemas.push(`Time ${time.id} tem nome vazio ou duplicado.`);
    nomesTime.add(nome);
    const pessoasDoTime = new Set<string>();
    for (const integrante of time.integrantes) {
      if (idsIntegrantes.has(integrante.id)) problemas.push(`Integrante ${integrante.id} está repetido.`);
      idsIntegrantes.add(integrante.id);
      if (!pessoas.has(integrante.pessoaId) || !cargos.has(integrante.cargoId)) problemas.push(`Integrante ${integrante.id} referencia pessoa ou cargo ausente.`);
      if (pessoasDoTime.has(integrante.pessoaId)) problemas.push(`A pessoa ${integrante.pessoaId} está repetida no time ${time.id}.`);
      pessoasDoTime.add(integrante.pessoaId);
    }
  }
  for (const escalacao of escala.escalacoesTime) {
    const timeDate = `${escalacao.timeId}\u0000${escalacao.data}`;
    if (!times.has(escalacao.timeId) || !dias.has(escalacao.data) || timeData.has(timeDate)) problemas.push(`Escalação ${escalacao.id} tem time, dia ou unicidade inválida.`);
    timeData.add(timeDate);
    const time = times.get(escalacao.timeId);
    const assignments = escala.atribuicoes.filter(item => item.escalacaoTimeId === escalacao.id);
    if (time && assignments.length !== time.integrantes.length) problemas.push(`Escalação ${escalacao.id} não corresponde aos integrantes do time.`);
    for (const integrante of time?.integrantes ?? []) {
      const assignment = assignments.find(item => item.integranteTimeId === integrante.id);
      if (!assignment || assignment.data !== escalacao.data || assignment.pessoaId !== integrante.pessoaId || assignment.cargoId !== integrante.cargoId) problemas.push(`Escalação ${escalacao.id} contém integrante sem atribuição válida.`);
    }
  }
  for (const a of escala.atribuicoes) {
    if (!dias.has(a.data)) problemas.push(`Atribuição ${a.id} usa um dia não selecionado.`);
    if (!pessoas.has(a.pessoaId) || !cargos.has(a.cargoId)) problemas.push(`Atribuição ${a.id} referencia pessoa ou cargo ausente.`);
    if (a.escalacaoTimeId || a.integranteTimeId) {
      const escalacao = a.escalacaoTimeId ? escalacoes.get(a.escalacaoTimeId) : undefined;
      const time = escalacao ? times.get(escalacao.timeId) : undefined;
      const integrante = time?.integrantes.find(item => item.id === a.integranteTimeId);
      if (!escalacao || !integrante || escalacao.data !== a.data || integrante.pessoaId !== a.pessoaId || integrante.cargoId !== a.cargoId) problemas.push(`Atribuição ${a.id} referencia uma escalação de time inválida.`);
    }
  }
  for (const l of escala.ligacoes) {
    const origem = atribuicoes.get(l.origemAtribuicaoId);
    const destino = atribuicoes.get(l.destinoAtribuicaoId);
    if (!origem || !destino || origem.data !== l.data || destino.data !== l.data || origem.id === destino.id || origem.escalacaoTimeId !== destino.escalacaoTimeId) problemas.push(`Ligação ${l.id} tem pontas inválidas ou cruza grupos.`);
  }
  return problemas;
}

export interface IntegranteTimeEntrada { pessoa: string; cargo: string }
export interface ResultadoTime { ok: boolean; error?: string; diasAfetados?: number }

export function salvarModeloTime(escala: Escala, timeId: Id | undefined, nome: string, entradas: IntegranteTimeEntrada[], cor?: string): ResultadoTime {
  const nomeLimpo = nomeExibicao(nome);
  if (!nomeLimpo) return { ok: false, error: "team.nameRequired" };
  if (escala.times.some(time => time.id !== timeId && normalizarNome(time.nome) === normalizarNome(nomeLimpo))) return { ok: false, error: "team.nameDuplicate" };
  const membros = entradas.map(item => ({ pessoa: nomeExibicao(item.pessoa), cargo: nomeExibicao(item.cargo) })).filter(item => item.pessoa || item.cargo);
  if (!membros.length) return { ok: false, error: "team.memberRequired" };
  if (membros.some(item => !item.pessoa || !item.cargo)) return { ok: false, error: "team.memberIncomplete" };
  const pessoaNames = new Set<string>();
  for (const membro of membros) {
    const nomePessoa = normalizarNome(membro.pessoa);
    if (pessoaNames.has(nomePessoa)) return { ok: false, error: "team.personDuplicate" };
    pessoaNames.add(nomePessoa);
  }
  const anterior = escala.times.find(time => time.id === timeId);
  if (timeId && !anterior) return { ok: false, error: "team.notFound" };
  const corTime = corHexValida(cor) ? cor.toLowerCase() : anterior?.cor ?? corAleatoriaTime(escala.times.filter(item => item.id !== timeId).map(item => item.cor));
  const integrantes = membros.map((membro, ordem) => {
    const pessoa = criarOuObterPessoa(escala, membro.pessoa);
    const cargo = criarOuObterCargo(escala, membro.cargo);
    const existente = anterior?.integrantes.find(item => item.pessoaId === pessoa.id && item.cargoId === cargo.id);
    return { id: existente?.id ?? criarId(), pessoaId: pessoa.id, cargoId: cargo.id, ordem };
  });
  const time: Time = { id: anterior?.id ?? criarId(), nome: nomeLimpo, ordem: anterior?.ordem ?? escala.times.length, cor: corTime, integrantes };
  if (!anterior) {
    escala.times.push(time);
    return { ok: true, diasAfetados: 0 };
  }
  escala.times = escala.times.map(item => item.id === anterior.id ? time : item);
  const escalacoes = escala.escalacoesTime.filter(item => item.timeId === time.id);
  const idsIntegrantes = new Set(integrantes.map(item => item.id));
  for (const escalacao of escalacoes) {
    for (const atribuicao of [...escala.atribuicoes]) {
      if (atribuicao.escalacaoTimeId === escalacao.id && !idsIntegrantes.has(atribuicao.integranteTimeId ?? "")) removerAtribuicao(escala, atribuicao.id);
    }
    for (const integrante of integrantes) {
      const atual = escala.atribuicoes.find(item => item.escalacaoTimeId === escalacao.id && item.integranteTimeId === integrante.id);
      if (!atual) escala.atribuicoes.push({ id: criarId(), pessoaId: integrante.pessoaId, cargoId: integrante.cargoId, data: escalacao.data, escalacaoTimeId: escalacao.id, integranteTimeId: integrante.id });
    }
  }
  return { ok: true, diasAfetados: escalacoes.length };
}

export function escalarTime(escala: Escala, timeId: Id, datas: DataISO[]): ResultadoTime {
  const time = escala.times.find(item => item.id === timeId);
  if (!time) return { ok: false, error: "team.notFound" };
  if (!time.integrantes.length || time.integrantes.some(member => !escala.pessoas.some(person => person.id === member.pessoaId) || !escala.cargos.some(role => role.id === member.cargoId))) return { ok: false, error: "team.memberRequired" };
  const diasUnicos = [...new Set(datas)].sort();
  if (!diasUnicos.length) return { ok: false, error: "team.dayRequired" };
  if (diasUnicos.some(day => !escala.dias.includes(day))) return { ok: false, error: "team.invalidDay" };
  if (diasUnicos.some(day => escala.escalacoesTime.some(item => item.timeId === timeId && item.data === day))) return { ok: false, error: "team.alreadyAssigned" };
  for (const data of diasUnicos) {
    const escalacaoTimeId = criarId();
    escala.escalacoesTime.push({ id: escalacaoTimeId, timeId, data });
    for (const integrante of time.integrantes) escala.atribuicoes.push({ id: criarId(), pessoaId: integrante.pessoaId, cargoId: integrante.cargoId, data, escalacaoTimeId, integranteTimeId: integrante.id });
  }
  return { ok: true, diasAfetados: diasUnicos.length };
}

export interface ImpactoTime { dias: number; atribuicoes: number; ligacoes: number }

export function removerTimeDoDia(escala: Escala, escalacaoId: Id): ImpactoTime | undefined {
  const escalacao = escala.escalacoesTime.find(item => item.id === escalacaoId);
  if (!escalacao) return undefined;
  const atribuicoes = escala.atribuicoes.filter(item => item.escalacaoTimeId === escalacaoId);
  const ids = new Set(atribuicoes.map(item => item.id));
  const ligacoes = escala.ligacoes.filter(item => item.data === escalacao.data && (ids.has(item.origemAtribuicaoId) || ids.has(item.destinoAtribuicaoId)));
  for (const item of atribuicoes) removerAtribuicao(escala, item.id);
  escala.escalacoesTime = escala.escalacoesTime.filter(item => item.id !== escalacaoId);
  return { dias: 1, atribuicoes: atribuicoes.length, ligacoes: ligacoes.length };
}

export function excluirModeloTime(escala: Escala, timeId: Id): ImpactoTime | undefined {
  const time = escala.times.find(item => item.id === timeId);
  if (!time) return undefined;
  const escalacoes = escala.escalacoesTime.filter(item => item.timeId === timeId);
  const idsEscalacoes = new Set(escalacoes.map(item => item.id));
  const atribuicoes = escala.atribuicoes.filter(item => item.escalacaoTimeId && idsEscalacoes.has(item.escalacaoTimeId));
  const ids = new Set(atribuicoes.map(item => item.id));
  const ligacoes = escala.ligacoes.filter(item => ids.has(item.origemAtribuicaoId) || ids.has(item.destinoAtribuicaoId));
  for (const item of atribuicoes) removerAtribuicao(escala, item.id);
  escala.escalacoesTime = escala.escalacoesTime.filter(item => item.timeId !== timeId);
  escala.times = escala.times.filter(item => item.id !== timeId).map((item, ordem) => ({ ...item, ordem }));
  return { dias: escalacoes.length, atribuicoes: atribuicoes.length, ligacoes: ligacoes.length };
}

export function reordenarTime(escala: Escala, timeId: Id, direcao: -1 | 1): void {
  const times = [...escala.times].sort((a, b) => a.ordem - b.ordem);
  const index = times.findIndex(item => item.id === timeId);
  const other = times[index + direcao];
  if (index < 0 || !other) return;
  [times[index].ordem, other.ordem] = [other.ordem, times[index].ordem];
  escala.times = times;
}

export function removerPessoaDaEscala(escala: Escala, pessoaId: Id): void {
  for (const atribuicao of [...escala.atribuicoes]) if (atribuicao.pessoaId === pessoaId) removerAtribuicao(escala, atribuicao.id);
  escala.times = escala.times.map(time => ({ ...time, integrantes: time.integrantes.filter(item => item.pessoaId !== pessoaId).map((item, ordem) => ({ ...item, ordem })) }));
  const timesVazios = new Set(escala.times.filter(time => !time.integrantes.length).map(time => time.id));
  const escalacoesVazias = new Set(escala.escalacoesTime.filter(item => timesVazios.has(item.timeId)).map(item => item.id));
  escala.escalacoesTime = escala.escalacoesTime.filter(item => !escalacoesVazias.has(item.id));
  escala.times = escala.times.filter(time => !timesVazios.has(time.id));
  escala.pessoas = escala.pessoas.filter(item => item.id !== pessoaId);
}

export function removerCargoDaEscala(escala: Escala, cargoId: Id): void {
  for (const atribuicao of [...escala.atribuicoes]) if (atribuicao.cargoId === cargoId) removerAtribuicao(escala, atribuicao.id);
  escala.times = escala.times.map(time => ({ ...time, integrantes: time.integrantes.filter(item => item.cargoId !== cargoId).map((item, ordem) => ({ ...item, ordem })) }));
  const timesVazios = new Set(escala.times.filter(time => !time.integrantes.length).map(time => time.id));
  const escalacoesVazias = new Set(escala.escalacoesTime.filter(item => timesVazios.has(item.timeId)).map(item => item.id));
  escala.escalacoesTime = escala.escalacoesTime.filter(item => !escalacoesVazias.has(item.id));
  escala.times = escala.times.filter(time => !timesVazios.has(time.id));
  escala.cargos = escala.cargos.filter(item => item.id !== cargoId).map((item, ordem) => ({ ...item, ordem }));
}

export function atribuicoesDoDia(escala: Escala, data: DataISO): Array<Atribuicao & { pessoa: Pessoa; cargo: Cargo }> {
  return escala.atribuicoes.filter(a => a.data === data).flatMap(a => {
    const pessoa = escala.pessoas.find(p => p.id === a.pessoaId);
    const cargo = escala.cargos.find(c => c.id === a.cargoId);
    return pessoa && cargo ? [{ ...a, pessoa, cargo }] : [];
  }).sort((a, b) => a.cargo.ordem - b.cargo.ordem || a.pessoa.nome.localeCompare(b.pessoa.nome, "pt-BR"));
}

export function linhasDaEscala(escala: Escala): LinhaEscala[] {
  const linhas: LinhaEscala[] = [];
  for (const data of [...escala.dias].sort()) {
    const escalacoes = escala.escalacoesTime.filter(item => item.data === data).sort((a, b) => (escala.times.find(time => time.id === a.timeId)?.ordem ?? Number.MAX_SAFE_INTEGER) - (escala.times.find(time => time.id === b.timeId)?.ordem ?? Number.MAX_SAFE_INTEGER));
    for (const escalacao of escalacoes) linhas.push({ id: escalacao.id, data, escalacaoTimeId: escalacao.id, timeId: escalacao.timeId, atribuicoes: escala.atribuicoes.filter(item => item.escalacaoTimeId === escalacao.id), vazia: false });
    const individuais = escala.atribuicoes.filter(item => item.data === data && !item.escalacaoTimeId);
    if (individuais.length) linhas.push({ id: `sem-time:${data}`, data, atribuicoes: individuais, vazia: false });
    if (!escalacoes.length && !individuais.length) linhas.push({ id: `vazia:${data}`, data, atribuicoes: [], vazia: true });
  }
  return linhas;
}
