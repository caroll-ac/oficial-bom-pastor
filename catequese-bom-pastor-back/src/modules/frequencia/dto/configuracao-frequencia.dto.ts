import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class AtualizarConfiguracaoFrequenciaDto {
  @ApiProperty({ minimum: 1, maximum: 100, example: 75, description: 'Presença mínima (%) abaixo da qual há alerta' })
  @IsInt({ message: 'O limite deve ser um número inteiro.' })
  @Min(1, { message: 'O limite deve ser de 1% a 100%.' })
  @Max(100, { message: 'O limite deve ser de 1% a 100%.' })
  limitePercentual: number;

  @ApiProperty({ minimum: 1, maximum: 1000, example: 3, description: 'Registros mínimos para gerar alerta' })
  @IsInt({ message: 'O mínimo de registros deve ser um número inteiro.' })
  @Min(1, { message: 'O mínimo de registros deve ser um inteiro positivo.' })
  @Max(1000, { message: 'O mínimo de registros deve ser no máximo 1000.' })
  minimoRegistros: number;
}
