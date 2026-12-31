import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum } from 'class-validator';
import { TipoDocumento } from '../../documento/dto/create-documento.dto';

/** Revisão de um documento já enviado pela matrícula (os arquivos são enviados em POST /matriculas/:id/documentos). */
export class UpdateCatequizandoDocumentoDto {
  @ApiProperty({ enum: TipoDocumento })
  @IsEnum(TipoDocumento)
  tipo: TipoDocumento;

  @ApiProperty({ description: 'true aprova o documento; false o devolve para PENDENTE' })
  @IsBoolean()
  aprovado: boolean;
}
