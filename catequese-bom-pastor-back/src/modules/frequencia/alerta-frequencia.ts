/**
 * Regras do acompanhamento de frequência (alerta de apoio ao Coordenador; não é reprovação nem altera matrícula).
 *
 * Limite e mínimo de registros são configurados pelo Administrador e ficam no banco (FrequenciaConfiguracao, id = 1).
 * Até a primeira gravação valem os padrões abaixo. Só entram encontros já realizados: essa regra é fixa, porque
 * contar encontros futuros geraria chamadas "pendentes" que ainda não podem existir.
 */
export const LIMITE_FREQUENCIA_PADRAO = 75;
export const MINIMO_REGISTROS_PADRAO = 3;
export const ID_CONFIGURACAO_FREQUENCIA = 1;

export interface ConfiguracaoFrequencia {
  limitePercentual: number;
  minimoRegistros: number;
}

type LeitorConfiguracao = {
  frequenciaConfiguracao: {
    findUnique(args: {
      where: { id: number };
      select: { limitePercentual: true; minimoRegistros: true };
    }): PromiseLike<ConfiguracaoFrequencia | null>;
  };
};

/** Lê a configuração global; sem a linha, devolve os padrões. Sempre consulta o banco (sem cache). */
export async function carregarConfiguracaoFrequencia(prisma: LeitorConfiguracao): Promise<ConfiguracaoFrequencia> {
  const atual = await prisma.frequenciaConfiguracao.findUnique({
    where: { id: ID_CONFIGURACAO_FREQUENCIA },
    select: { limitePercentual: true, minimoRegistros: true },
  });
  return {
    limitePercentual: atual?.limitePercentual ?? LIMITE_FREQUENCIA_PADRAO,
    minimoRegistros: atual?.minimoRegistros ?? MINIMO_REGISTROS_PADRAO,
  };
}

/**
 * Mesma fórmula das estatísticas da turma: presença = presentes / (presentes + ausentes + justificados), arredondada.
 * A falta justificada continua sendo registro de não presença; encontros cancelados nem entram na contagem.
 * Exatamente no limite não é alerta.
 */
export function avaliarFrequencia(
  presentes: number,
  total: number,
  limite: number = LIMITE_FREQUENCIA_PADRAO,
  minimoRegistros: number = MINIMO_REGISTROS_PADRAO,
) {
  const percentualPresenca = total > 0 ? Math.round((presentes / total) * 100) : 0;
  return { percentualPresenca, abaixoDoLimite: total >= minimoRegistros && percentualPresenca < limite };
}
