import { ArrayMaxSize, ArrayNotEmpty, MaxLength, IsString, IsEnum, IsArray, ValidateNested, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum StatusFrequencia {
  PRESENTE = 'PRESENTE',
  AUSENTE = 'AUSENTE',
  JUSTIFICADO = 'JUSTIFICADO',
}

export class PresencaDto {
  @ApiProperty({ example: '1', description: 'ID do catequizando' })
  @IsString()
  catequizandoId: string;

  @ApiProperty({
    enum: StatusFrequencia,
    example: StatusFrequencia.PRESENTE,
    description: 'Status de presença',
  })
  @IsEnum(StatusFrequencia)
  status: StatusFrequencia;

  @ApiPropertyOptional({ example: 'Doença', description: 'Motivo da justificativa (obrigatório ao justificar uma falta)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}

export class RegistrarFrequenciaDto {
  @ApiProperty({ example: '1', description: 'ID do encontro' })
  @IsString()
  encontroId: string;

  @ApiProperty({ type: [PresencaDto], description: 'Array de presenças' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PresencaDto)
  presencas: PresencaDto[];
}

export class AtualizarFrequenciaDto {
  @ApiProperty({ enum: StatusFrequencia })
  @IsEnum(StatusFrequencia)
  status: StatusFrequencia;

  @ApiPropertyOptional({ example: 'Doença', description: 'Motivo da justificativa' })
  @IsOptional()
  @IsString()
  motivo?: string;
}

export class JustificativaDto {
  @ApiProperty({ example: '1', description: 'ID da frequência' })
  @IsString()
  frequenciaId: string;

  @ApiProperty({ example: 'Doença', description: 'Motivo' })
  @IsString()
  motivo: string;

  @ApiPropertyOptional({ description: 'Arquivo comprovante' })
  @IsOptional()
  @IsString()
  arquivoComprovante?: string;
}
