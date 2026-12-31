import { IsString, IsInt, IsOptional, Min, Max, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class CreateTurmaDto {
  @ApiProperty({ description: 'Nome da turma' })
  @IsString()
  @IsNotEmpty()
  nome: string;

  @ApiProperty({ description: 'Ano/ciclo da turma (1-3)', example: 1 })
  @IsInt()
  @Min(1)
  @Max(3)
  ano: number;

  @ApiProperty({
    description: 'ID da etapa catequética',
    example: '1',
  })
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }) => String(value))
  etapaId: string;

  @ApiPropertyOptional({ description: 'Horário da turma (ex: 14:30)' })
  @IsOptional()
  @IsString()
  horario?: string;

  @ApiPropertyOptional({ description: 'Local/sala da turma' })
  @IsOptional()
  @IsString()
  local?: string;
}

export class UpdateTurmaDto {
  @ApiPropertyOptional({ description: 'Nome da turma' })
  @IsOptional()
  @IsString()
  nome?: string;

  @ApiPropertyOptional({ description: 'Ano/ciclo da turma (1-3)', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  ano?: number;

  @ApiPropertyOptional({ description: 'Horário da turma (ex: 14:30)' })
  @IsOptional()
  @IsString()
  horario?: string;

  @ApiPropertyOptional({ description: 'Local/sala da turma' })
  @IsOptional()
  @IsString()
  local?: string;
}
