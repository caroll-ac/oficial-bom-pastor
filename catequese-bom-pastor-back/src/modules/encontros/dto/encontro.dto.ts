import { IsString, IsDateString, IsNotEmpty, IsOptional, IsNumber, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CriarEncontroDto {
  @ApiProperty({ example: '1', description: 'ID da turma' })
  @IsString()
  turmaId: string;

  @ApiProperty({ example: '2024-02-15T14:30:00Z', description: 'Data e hora do encontro' })
  @IsDateString()
  data: string;

  @ApiProperty({ example: 'Introdução ao Evangelho', description: 'Tema do encontro' })
  @IsString()
  tema: string;

  @ApiProperty({ example: '1', description: 'ID do conteúdo catequético (obrigatório)' })
  @IsNotEmpty({ message: 'Informe o conteúdo catequético' })
  @IsString({ message: 'Conteúdo inválido' })
  @Matches(/^[1-9]\d{0,18}$/, { message: 'Conteúdo inválido' })
  conteudoId: string;

  @ApiPropertyOptional({ example: 'Discussão sobre princípios cristãos', description: 'Observações' })
  @IsOptional()
  @IsString()
  observacoes?: string;
}

export class AtualizarEncontroDto {
  @ApiPropertyOptional({ example: '2024-02-15T14:30:00Z', description: 'Data e hora do encontro' })
  @IsOptional()
  @IsDateString()
  data?: string;

  @ApiPropertyOptional({ example: 'Introdução ao Evangelho', description: 'Tema do encontro' })
  @IsOptional()
  @IsString()
  tema?: string;

  @ApiPropertyOptional({ example: '1', description: 'ID do conteúdo catequético' })
  @IsOptional()
  @IsString()
  conteudoId?: string;

  @ApiPropertyOptional({ example: 'Discussão sobre princípios cristãos', description: 'Observações' })
  @IsOptional()
  @IsString()
  observacoes?: string;
}

export class CancelarEncontroDto {
  @ApiProperty({ example: 'Falta de sala disponível', description: 'Motivo do cancelamento' })
  @IsString()
  motivo: string;
}

export class ListarEncontrosDto {
  @ApiPropertyOptional({ example: '1', description: 'ID da turma para filtrar' })
  @IsOptional()
  @IsString()
  turmaId?: string;

  @ApiPropertyOptional({ example: 20, description: 'Limite de registros' })
  @IsOptional()
  @IsNumber()
  limit?: number;

  @ApiPropertyOptional({ example: 0, description: 'Offset para paginação' })
  @IsOptional()
  @IsNumber()
  offset?: number;
}

export class EncontroResponseDto {
  id: string;
  turmaId: string;
  conteudoId: string;
  data: Date;
  tema: string;
  observacoes?: string;
  turma?: {
    id: string;
    nome: string;
    etapa?: {
      id: string;
      nome: string;
    };
  };
  conteudo?: {
    id: string;
    titulo: string;
  };
  frequencias?: Array<{
    id: string;
    catequizandoId: string;
    status: string;
  }>;
  _count?: {
    frequencias: number;
  };
}
