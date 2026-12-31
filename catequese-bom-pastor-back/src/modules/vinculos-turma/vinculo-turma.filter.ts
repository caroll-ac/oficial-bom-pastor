import { ArgumentsHost, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { traduzirErroVinculo } from './vinculo-turma.errors';

/**
 * Converte violações de integridade do histórico de vínculos (CT001), que o banco levanta inclusive no COMMIT, em 409.
 * Qualquer outro erro segue o tratamento padrão do Nest, sem alteração.
 */
@Catch()
export class VinculoTurmaExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    super.catch(traduzirErroVinculo(exception) ?? exception, host);
  }
}
