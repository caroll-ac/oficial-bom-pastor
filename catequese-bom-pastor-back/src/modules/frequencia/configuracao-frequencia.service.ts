import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseId } from '../../common/utils/parse-id';
import {
  ID_CONFIGURACAO_FREQUENCIA,
  LIMITE_FREQUENCIA_PADRAO,
  MINIMO_REGISTROS_PADRAO,
} from './alerta-frequencia';
import { AtualizarConfiguracaoFrequenciaDto } from './dto/configuracao-frequencia.dto';

@Injectable()
export class ConfiguracaoFrequenciaService {
  constructor(private readonly prisma: PrismaService) {}

  private formatar(
    atual: {
      limitePercentual: number;
      minimoRegistros: number;
      atualizadoEm: Date;
      atualizador: { nome: string } | null;
    } | null,
  ) {
    return {
      limitePercentual: atual?.limitePercentual ?? LIMITE_FREQUENCIA_PADRAO,
      minimoRegistros: atual?.minimoRegistros ?? MINIMO_REGISTROS_PADRAO,
      // Regra fixa (não configurável): encontro futuro nunca é chamada pendente.
      apenasEncontrosRealizados: true,
      padrao: { limitePercentual: LIMITE_FREQUENCIA_PADRAO, minimoRegistros: MINIMO_REGISTROS_PADRAO },
      personalizada: atual !== null,
      atualizadoEm: atual?.atualizadoEm ?? null,
      atualizadoPorNome: atual?.atualizador?.nome ?? null,
    };
  }

  private readonly selecao = {
    limitePercentual: true,
    minimoRegistros: true,
    atualizadoEm: true,
    atualizador: { select: { nome: true } },
  } as const;

  async obter() {
    const atual = await this.prisma.frequenciaConfiguracao.findUnique({
      where: { id: ID_CONFIGURACAO_FREQUENCIA },
      select: this.selecao,
    });
    return this.formatar(atual);
  }

  /** Só altera a configuração dos alertas: cálculos, registros históricos e matrículas não são tocados. */
  async atualizar(usuarioId: string, dto: AtualizarConfiguracaoFrequenciaDto) {
    const dados = {
      limitePercentual: dto.limitePercentual,
      minimoRegistros: dto.minimoRegistros,
      atualizadoPor: parseId(usuarioId),
    };
    const atual = await this.prisma.frequenciaConfiguracao.upsert({
      where: { id: ID_CONFIGURACAO_FREQUENCIA },
      create: { id: ID_CONFIGURACAO_FREQUENCIA, ...dados },
      update: dados,
      select: this.selecao,
    });
    return this.formatar(atual);
  }
}
