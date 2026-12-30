import { Prisma } from '@prisma/client';
import { ResumoChamada, resumoChamada } from './chamada';

/**
 * Composição HISTÓRICA da turma para o cálculo da chamada.
 *
 * Quem era esperado em um encontro é quem tinha vínculo com a turma na data dele (`inicioEm <= data < fimEm`),
 * e não quem está na turma hoje. Vínculos LEGADO têm `inicioEm` nulo (início desconhecido): valem como
 * "já na turma" até `fimEm`, sem inventar data, e o encontro é marcado conforme a confiabilidade abaixo.
 */
export type ConfiabilidadeChamada = 'CONFIRMADA' | 'LEGADA' | 'NECESSITA_REVISAO';

export type MotivoConfiabilidade =
  /** Encontro anterior ao marco T0: a composição vem de vínculos legados, sem data de início conhecida. */
  | 'ANTERIOR_AO_MARCO'
  /** Há registros de frequência de quem não tinha vínculo com a turma na data do encontro. */
  | 'REGISTROS_FORA_DO_VINCULO'
  /** A composição depende de vínculo LEGADO com início desconhecido: estimada, nunca comprovada. */
  | 'VINCULO_LEGADO_SEM_INICIO'
  /** Sem marco T0 gravado não há como afirmar a confiabilidade (nenhum fallback silencioso). */
  | 'MARCO_AUSENTE';

export interface VinculoPeriodo {
  catequizandoId: bigint;
  turmaId: bigint;
  inicioEm: Date | null;
  fimEm: Date | null;
}

export interface ChamadaHistorica extends ResumoChamada {
  confiabilidade: ConfiabilidadeChamada;
  motivos: MotivoConfiabilidade[];
  /** Registros de frequência de pessoas sem vínculo com a turma na data do encontro (não contam como esperados). */
  foraDoVinculo: number;
  /** Nenhum catequizando na turma na data: não há chamada a fazer. */
  semParticipantes: boolean;
  /** Ids (texto) dos esperados na data, para quem precisa listar a chamada. */
  esperadosIds: string[];
}

export interface EncontroParaAvaliar {
  id: bigint;
  turmaId: bigint;
  data: Date;
}

/** `inicioEm <= data < fimEm`; início nulo (legado) = já estava na turma; fim nulo = vínculo aberto. */
export function vinculoCobreData(v: Pick<VinculoPeriodo, 'inicioEm' | 'fimEm'>, data: Date): boolean {
  const t = data.getTime();
  if (v.inicioEm && v.inicioEm.getTime() > t) return false;
  if (v.fimEm && v.fimEm.getTime() <= t) return false;
  return true;
}

/** Função pura: avalia um encontro a partir dos vínculos da turma, do marco T0 e de quem tem registro. */
export function avaliarChamadaHistorica(entrada: {
  data: Date;
  vinculos: VinculoPeriodo[];
  marcoEm: Date | null;
  registradosIds: string[];
}): ChamadaHistorica {
  const esperados = new Set<string>();
  let dependeDeLegado = false;
  for (const v of entrada.vinculos) {
    if (!vinculoCobreData(v, entrada.data)) continue;
    esperados.add(v.catequizandoId.toString());
    if (!v.inicioEm) dependeDeLegado = true;
  }
  const registradosUnicos = new Set(entrada.registradosIds);
  let dentro = 0;
  for (const id of registradosUnicos) if (esperados.has(id)) dentro++;
  const foraDoVinculo = registradosUnicos.size - dentro;

  const motivos: MotivoConfiabilidade[] = [];
  if (!entrada.marcoEm) motivos.push('MARCO_AUSENTE');
  else if (entrada.data.getTime() < entrada.marcoEm.getTime()) motivos.push('ANTERIOR_AO_MARCO');
  if (dependeDeLegado) motivos.push('VINCULO_LEGADO_SEM_INICIO');
  if (foraDoVinculo > 0) motivos.push('REGISTROS_FORA_DO_VINCULO');

  const confiabilidade: ConfiabilidadeChamada =
    motivos.includes('MARCO_AUSENTE') || motivos.includes('REGISTROS_FORA_DO_VINCULO')
      ? 'NECESSITA_REVISAO'
      : motivos.length > 0
        ? 'LEGADA'
        : 'CONFIRMADA';

  return {
    ...resumoChamada(dentro, esperados.size),
    confiabilidade,
    motivos,
    foraDoVinculo,
    semParticipantes: esperados.size === 0,
    esperadosIds: [...esperados],
  };
}

type Cliente = Pick<Prisma.TransactionClient, 'catequizandoTurmaVinculo' | 'historicoVinculosMarco' | 'frequencia'>;

/**
 * Avalia vários encontros com 3 consultas no total (vínculos das turmas no intervalo de datas, marco T0 e
 * registros de frequência), sem consulta por encontro. Devolve um mapa idDoEncontro -> chamada histórica.
 */
export async function avaliarEncontros(
  prisma: Cliente,
  encontros: EncontroParaAvaliar[],
): Promise<Map<string, ChamadaHistorica>> {
  const resultado = new Map<string, ChamadaHistorica>();
  if (encontros.length === 0) return resultado;

  const turmaIds = [...new Set(encontros.map((e) => e.turmaId.toString()))].map((id) => BigInt(id));
  const tempos = encontros.map((e) => e.data.getTime());
  const menor = new Date(Math.min(...tempos));
  const maior = new Date(Math.max(...tempos));

  const [vinculos, marco, registros] = await Promise.all([
    prisma.catequizandoTurmaVinculo.findMany({
      where: {
        turmaId: { in: turmaIds },
        AND: [
          { OR: [{ inicioEm: null }, { inicioEm: { lte: maior } }] },
          { OR: [{ fimEm: null }, { fimEm: { gt: menor } }] },
        ],
      },
      select: { catequizandoId: true, turmaId: true, inicioEm: true, fimEm: true },
    }),
    prisma.historicoVinculosMarco.findUnique({ where: { id: 1 }, select: { marcoEm: true } }),
    prisma.frequencia.findMany({
      where: { encontroId: { in: encontros.map((e) => e.id) } },
      select: { encontroId: true, catequizandoId: true },
    }),
  ]);

  const vinculosPorTurma = new Map<string, VinculoPeriodo[]>();
  for (const v of vinculos) {
    const chave = v.turmaId.toString();
    const lista = vinculosPorTurma.get(chave) ?? [];
    lista.push(v);
    vinculosPorTurma.set(chave, lista);
  }
  const registrosPorEncontro = new Map<string, string[]>();
  for (const r of registros) {
    const chave = r.encontroId.toString();
    const lista = registrosPorEncontro.get(chave) ?? [];
    lista.push(r.catequizandoId.toString());
    registrosPorEncontro.set(chave, lista);
  }

  for (const e of encontros) {
    resultado.set(
      e.id.toString(),
      avaliarChamadaHistorica({
        data: e.data,
        vinculos: vinculosPorTurma.get(e.turmaId.toString()) ?? [],
        marcoEm: marco?.marcoEm ?? null,
        registradosIds: registrosPorEncontro.get(e.id.toString()) ?? [],
      }),
    );
  }
  return resultado;
}

/** Parte da avaliação que vai para a API (sem a lista de ids). */
export function paraResposta(c: ChamadaHistorica) {
  return {
    situacao: c.situacao,
    registrados: c.registrados,
    esperados: c.esperados,
    confiabilidade: c.confiabilidade,
    motivos: c.motivos,
    foraDoVinculo: c.foraDoVinculo,
    semParticipantes: c.semParticipantes,
  };
}
