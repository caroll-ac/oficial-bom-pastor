import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DesvincularTurmaDto {
  @ApiProperty({ example: 'Família mudou de cidade', description: 'Motivo da desvinculação (obrigatório)' })
  @IsString({ message: 'Informe a justificativa.' })
  @IsNotEmpty({ message: 'Informe a justificativa.' })
  @MaxLength(500, { message: 'A justificativa deve ter no máximo 500 caracteres.' })
  justificativa: string;
}
