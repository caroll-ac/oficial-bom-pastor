import { ApiProperty } from '@nestjs/swagger';

export class ResponsavelMatriculaResponseDto {
  @ApiProperty()
  nome: string;

  @ApiProperty()
  cpf: string;

  @ApiProperty()
  parentesco: string;

  @ApiProperty({ type: String, format: 'date-time' })
  dataNascimento: Date;

  @ApiProperty()
  telefone: string;

  @ApiProperty()
  whatsapp: string;

  @ApiProperty()
  email: string;
}

export class CatequizandoMatriculaResponseDto {
  @ApiProperty()
  nome: string;

  @ApiProperty({ type: String, format: 'date-time' })
  dataNascimento: Date;

  @ApiProperty()
  endereco: string;

  @ApiProperty()
  telefoneEmergencia: string;
}

export class EtapaMatriculaResponseDto {
  @ApiProperty({ example: '1' })
  id: string;

  @ApiProperty()
  nome: string;
}

export class MatriculaResponseDto {
  @ApiProperty({ example: '9007199254740995', description: 'Protocolo da matrícula' })
  protocolo: string;

  @ApiProperty({ type: ResponsavelMatriculaResponseDto })
  responsavel: ResponsavelMatriculaResponseDto;

  @ApiProperty({ type: CatequizandoMatriculaResponseDto })
  catequizando: CatequizandoMatriculaResponseDto;

  @ApiProperty({ type: EtapaMatriculaResponseDto })
  etapa: EtapaMatriculaResponseDto;

  @ApiProperty({ example: 'PENDENTE' })
  status: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  dataSolicitacao: Date | null;

  @ApiProperty({
    type: String,
    nullable: true,
    required: false,
    description: 'Resultado da última análise da Secretaria (só na listagem)',
  })
  ultimaAnaliseSecretaria?: string | null;
}
