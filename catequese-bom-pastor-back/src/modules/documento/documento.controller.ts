import { Body, Controller, Get, Param, Patch, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { USER_ROLES } from '../../common/constants/user-roles';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AdicionarDocumentoDto, AtualizarDocumentoDto, SubstituirDocumentoDto } from './dto/operacao-documento.dto';
import { DocumentoService, UsuarioAutenticado } from './documento.service';
import { DocumentUpload, MAX_DOCUMENT_SIZE } from '../../common/storage/document-upload';

@ApiTags('documentos')
@ApiBearerAuth()
@Controller('matriculas/:id/documentos')
export class DocumentoController {
  constructor(private readonly documentos: DocumentoService) {}

  @Post()
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiOperation({ summary: 'Adicionar documento com arquivo' })
  @UseInterceptors(FileInterceptor('arquivo', { limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 1 } }))
  criar(
    @Param('id') id: string,
    @GetUser('id') usuarioId: string,
    @Body() dto: AdicionarDocumentoDto,
    @UploadedFile() arquivo: DocumentUpload,
  ) {
    return this.documentos.criar(id, usuarioId, dto, arquivo);
  }

  @Put(':documentoId/substituicao')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiOperation({ summary: 'Substituir arquivo de um documento' })
  @UseInterceptors(FileInterceptor('arquivo', { limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 1 } }))
  substituir(
    @Param('id') id: string,
    @Param('documentoId') documentoId: string,
    @GetUser('id') usuarioId: string,
    @Body() dto: SubstituirDocumentoDto,
    @UploadedFile() arquivo: DocumentUpload,
  ) {
    return this.documentos.substituir(id, documentoId, usuarioId, dto, arquivo);
  }

  @Patch(':documentoId')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiOperation({ summary: 'Atualizar status ou parecer de documento' })
  atualizar(
    @Param('id') id: string,
    @Param('documentoId') documentoId: string,
    @GetUser('id') usuarioId: string,
    @Body() dto: AtualizarDocumentoDto,
  ) {
    return this.documentos.atualizar(id, documentoId, usuarioId, dto);
  }

  @Get()
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL)
  @ApiOperation({ summary: 'Listar documentos da matrícula' })
  listar(@Param('id') id: string, @GetUser() usuario: UsuarioAutenticado) {
    return this.documentos.listar(id, usuario);
  }

  @Get(':documentoId')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL)
  @ApiOperation({ summary: 'Consultar documento da matrícula' })
  buscar(@Param('id') id: string, @Param('documentoId') documentoId: string, @GetUser() usuario: UsuarioAutenticado) {
    return this.documentos.buscar(id, documentoId, usuario);
  }

  @Get(':documentoId/arquivo')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR, USER_ROLES.SECRETARIA, USER_ROLES.RESPONSAVEL)
  @ApiOperation({ summary: 'Obter link temporário para documento autorizado' })
  arquivo(@Param('id') id: string, @Param('documentoId') documentoId: string, @GetUser() usuario: UsuarioAutenticado) {
    return this.documentos.arquivo(id, documentoId, usuario);
  }
}
