import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { trim } from './parecer-secretaria.dto';

const ID_DECIMAL = /^[1-9]\d{0,18}$/;

export class CorrigirEtapaDto {
  @ApiProperty({ example: '2', description: 'Nova etapa da matrícula (ID decimal)' })
  @IsString()
  @Matches(ID_DECIMAL, { message: 'etapaId inválido' })
  etapaId: string;

  @ApiPropertyOptional({ example: '5', description: 'Turma da nova etapa que receberá o catequizando' })
  @IsOptional()
  @IsString()
  @Matches(ID_DECIMAL, { message: 'turmaId inválido' })
  turmaId?: string;

  @ApiProperty({ minLength: 3, maxLength: 500, description: 'Motivo da correção (fica registrado no histórico)' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(500)
  motivo: string;
}
