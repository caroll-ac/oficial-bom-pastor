import { IsString, IsDateString, IsOptional, IsIn, MaxLength, IsNotEmpty, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const SITUACOES = ['ATIVO', 'INATIVO'];

export class CreateCatequizandoDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nome: string;

  @ApiProperty()
  @IsDateString()
  dataNascimento: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  sexo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  endereco?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefoneEmergencia?: string;

  @ApiPropertyOptional({ enum: SITUACOES })
  @IsOptional()
  @IsIn(SITUACOES)
  situacao?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dataIngresso?: string;

  @ApiPropertyOptional({ description: 'Somente coordenação/administração/secretaria; responsável não define turma.' })
  @IsOptional()
  @Matches(/^\d+$/)
  turmaId?: string;

  @ApiPropertyOptional({ description: 'Obrigatório para a equipe; ignorado/derivado da sessão para o responsável.' })
  @IsOptional()
  @Matches(/^\d+$/)
  responsavelId?: string;
}

export class UpdateCatequizandoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nome?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dataNascimento?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  sexo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  endereco?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telefoneEmergencia?: string;

  @ApiPropertyOptional({ enum: SITUACOES })
  @IsOptional()
  @IsIn(SITUACOES)
  situacao?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dataIngresso?: string;
}
