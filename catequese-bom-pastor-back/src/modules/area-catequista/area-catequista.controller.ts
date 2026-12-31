import { Body, Controller, Delete, Get, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { USER_ROLES } from '../../common/constants/user-roles';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { DocumentUpload, MAX_DOCUMENT_SIZE } from '../../common/storage/document-upload';
import { AreaCatequistaService } from './area-catequista.service';

class EventoDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) turmaId: string;
  @IsString() @IsNotEmpty() @MaxLength(200) titulo: string;
  @IsDateString() dataEvento: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsOptional() @IsString() @MaxLength(200) local?: string;
  @IsBoolean() obrigatorio: boolean;
}

class EventoAdminDto {
  // sem turma = evento geral da catequese
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) turmaId?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) titulo: string;
  @IsDateString() dataEvento: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
  @IsOptional() @IsString() @MaxLength(200) local?: string;
  @IsBoolean() obrigatorio: boolean;
}

class EncontroDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) turmaId: string;
  @IsString() @Matches(/^[1-9]\d{0,18}$/) conteudoId: string;
  @IsDateString() data: string;
  @IsOptional() @IsString() @MaxLength(200) tema?: string;
  @IsOptional() @IsString() @MaxLength(4000) observacoes?: string;
}

class PresencaDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) catequizandoId: string;
  @IsIn(['PRESENTE', 'AUSENTE']) status: 'PRESENTE' | 'AUSENTE';
}

class FrequenciaDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PresencaDto)
  presencas: PresencaDto[];
}

class ConteudoDto {
  @IsString() @IsNotEmpty() @MaxLength(200) titulo: string;
  @IsOptional() @IsString() @MaxLength(4000) descricao?: string;
}

class LiberacaoDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) catequistaId: string;
}

class EtapasConteudoDto {
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @Matches(/^[1-9]\d{0,18}$/, { each: true }) etapaIds: string[];
}

class MaterialDto {
  @IsString() @IsNotEmpty() @MaxLength(200) titulo: string;
  @IsOptional() @IsString() @MaxLength(100) categoria?: string;
}

class TurmaDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) etapaId: string;
  @IsString() @IsNotEmpty() @MaxLength(200) nome: string;
  @IsInt() @Min(1900) @Max(9999) ano: number;
  @IsOptional() @IsString() @MaxLength(200) horario?: string;
  @IsOptional() @IsString() @MaxLength(200) local?: string;
}

class CatequizandoDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) catequizandoId: string;
}

@Controller('area-catequista')
@Roles(USER_ROLES.CATEQUISTA)
export class AreaCatequistaController {
  constructor(private readonly service: AreaCatequistaService) {}

  @Get('turmas') turmas(@GetUser('id') id: string) {
    return this.service.turmas(id);
  }
  @Get('alertas-frequencia') alertasFrequencia(@GetUser('id') id: string) {
    return this.service.alertasFrequencia(id);
  }
  @Get('turmas/:turmaId/catequizandos/:catequizandoId') catequizandoDaTurma(
    @GetUser('id') id: string,
    @Param('turmaId') turmaId: string,
    @Param('catequizandoId') catequizandoId: string,
  ) {
    return this.service.catequizandoDaTurma(id, turmaId, catequizandoId);
  }
  @Get('materiais') materiais(@GetUser('id') id: string) {
    return this.service.materiais(id);
  }
  @Get('materiais/:materialId/arquivo') arquivo(@GetUser('id') id: string, @Param('materialId') materialId: string) {
    return this.service.arquivo(id, materialId);
  }
  @Get('eventos') eventos(@GetUser('id') id: string) {
    return this.service.eventos(id);
  }
  @Post('eventos') criarEvento(@GetUser('id') id: string, @Body() dto: EventoDto) {
    return this.service.criarEvento(id, dto);
  }
  @Put('eventos/:eventoId') editarEvento(
    @GetUser('id') id: string,
    @Param('eventoId') eventoId: string,
    @Body() dto: EventoDto,
  ) {
    return this.service.editarEvento(id, eventoId, dto);
  }

  @Get('encontros') encontros(@GetUser('id') id: string) {
    return this.service.encontros(id);
  }
  @Post('encontros') criarEncontro(@GetUser('id') id: string, @Body() dto: EncontroDto) {
    return this.service.criarEncontro(id, dto);
  }
  @Put('encontros/:encontroId/frequencia') frequencia(
    @GetUser('id') id: string,
    @Param('encontroId') encontroId: string,
    @Body() dto: FrequenciaDto,
  ) {
    return this.service.salvarFrequencia(id, encontroId, dto.presencas);
  }
}

// Gestão de conteúdos: Administrador e Coordenador. Este controller não expõe exclusão de conteúdos nem de materiais.
@Controller('administracao/conteudos')
@Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
export class AdministracaoConteudoController {
  constructor(private readonly service: AreaCatequistaService) {}
  @Get() listar() {
    return this.service.conteudosAdmin();
  }
  @Get('catequistas') catequistas() {
    return this.service.catequistas();
  }
  @Post() criar(@Body() dto: ConteudoDto) {
    return this.service.criarConteudo(dto);
  }
  @Post(':id/liberacoes') liberar(
    @GetUser('id') usuarioId: string,
    @Param('id') id: string,
    @Body() dto: LiberacaoDto,
  ) {
    return this.service.liberarConteudo(usuarioId, id, dto.catequistaId);
  }

  @Delete(':id/liberacoes/:catequistaId') revogar(
    @GetUser('id') usuarioId: string,
    @Param('id') id: string,
    @Param('catequistaId') catequistaId: string,
  ) {
    return this.service.revogarConteudo(usuarioId, id, catequistaId);
  }

  @Put(':id/etapas') etapas(@Param('id') id: string, @Body() dto: EtapasConteudoDto) {
    return this.service.definirEtapasConteudo(id, dto.etapaIds);
  }

  @Post(':id/materiais')
  @UseInterceptors(FileInterceptor('arquivo', { limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 1 } }))
  material(@Param('id') id: string, @Body() dto: MaterialDto, @UploadedFile() arquivo: DocumentUpload) {
    return this.service.adicionarMaterial(id, dto, arquivo);
  }
}

// Gestão operacional de turmas: Administrador e Coordenador (nada destrutivo neste controller).
@Controller('administracao/turmas')
@Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
export class AdministracaoTurmaController {
  constructor(private readonly service: AreaCatequistaService) {}
  @Get() listar() {
    return this.service.turmasAdmin();
  }
  @Get('etapas') etapas() {
    return this.service.etapas();
  }
  @Get('catequistas') catequistas() {
    return this.service.catequistas();
  }
  @Get('catequistas-vinculos') catequistasVinculos() {
    return this.service.catequistasComTurmas();
  }
  @Get('catequizandos-disponiveis') catequizandos() {
    return this.service.catequizandosDisponiveis();
  }
  @Post() criar(@Body() dto: TurmaDto) {
    return this.service.criarTurma(dto);
  }
  @Post(':id/catequistas') vincularCatequista(@Param('id') id: string, @Body() dto: LiberacaoDto) {
    return this.service.vincularCatequista(id, dto.catequistaId);
  }
  // Remove apenas o vínculo catequista-turma; encontros e frequência já registrados não são alterados.
  @Delete(':id/catequistas/:catequistaId') desvincularCatequista(
    @Param('id') id: string,
    @Param('catequistaId') catequistaId: string,
  ) {
    return this.service.desvincularCatequista(id, catequistaId);
  }
  @Post(':id/catequizandos') vincularCatequizando(
    @Param('id') id: string,
    @Body() dto: CatequizandoDto,
    @GetUser('id') usuarioId: string,
  ) {
    return this.service.vincularCatequizando(id, dto.catequizandoId, usuarioId);
  }
}

// Cronograma de eventos: Administrador e Coordenador consultam; eventos gerais só o Administrador cria/edita. Sem exclusão.
@Controller('administracao/eventos')
@Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
export class AdministracaoEventoController {
  constructor(private readonly service: AreaCatequistaService) {}
  @Get() listar(@Query('turmaId') turmaId?: string) {
    return this.service.eventosAdmin(turmaId);
  }
  @Post() criar(@GetUser('perfis') perfis: string[], @Body() dto: EventoAdminDto) {
    return this.service.criarEventoAdmin(perfis, dto);
  }
  @Put(':id') editar(@GetUser('perfis') perfis: string[], @Param('id') id: string, @Body() dto: EventoAdminDto) {
    return this.service.editarEventoAdmin(perfis, id, dto);
  }
}
