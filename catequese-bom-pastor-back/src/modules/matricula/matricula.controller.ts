import { Body, Controller, Get, Param, Patch, Post, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { USER_ROLES } from '../../common/constants/user-roles';
import { Roles } from '../../common/decorators/roles.decorator';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { CorrigirEtapaDto } from './dto/corrigir-etapa.dto';
import { CreateMatriculaDto } from './dto/create-matricula.dto';
import { DecisaoCoordenadorDto, DecisaoCoordenadorResponseDto } from './dto/decisao-coordenador.dto';
import { MatriculaDetalheResponseDto } from './dto/matricula-detalhe-response.dto';
import { MatriculaResponseDto } from './dto/matricula-response.dto';
import { ParecerSecretariaDto, ParecerSecretariaResponseDto } from './dto/parecer-secretaria.dto';
import { MatriculaService } from './matricula.service';
import { MatriculaPeriodoGuard } from '../portal/periodo.guard';
import { DocumentUpload, MAX_DOCUMENT_SIZE } from '../../common/storage/document-upload';
import { TipoDocumento } from '../documento/dto/create-documento.dto';

type MatriculaFiles = Partial<Record<TipoDocumento, DocumentUpload[]>>;

@ApiTags('matriculas')
@Controller()
export class MatriculaController {
  constructor(private readonly matriculaService: MatriculaService) {}

  @Get('etapas')
  @Public()
  @ApiOperation({ summary: 'Listar etapas catequéticas ativas' })
  @ApiResponse({ status: 200, description: 'Etapas ativas ordenadas' })
  listarEtapas() {
    return this.matriculaService.listarEtapas();
  }

  @Get('secretaria/painel')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Resumo operacional da Secretaria (matrículas e rematrículas que exigem ação)' })
  painelSecretaria() {
    return this.matriculaService.painelSecretaria();
  }

  @Get('matriculas')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar matrículas para análise' })
  @ApiResponse({ status: 200, type: [MatriculaResponseDto] })
  listar(): Promise<MatriculaResponseDto[]> {
    return this.matriculaService.listar();
  }

  @Get('matriculas/minhas')
  @Roles(USER_ROLES.RESPONSAVEL)
  @ApiOperation({ summary: 'Listar matrículas aprovadas do responsável autenticado' })
  minhas(@GetUser('id') usuarioId: string) {
    return this.matriculaService.listarMinhas(usuarioId);
  }

  @Get('matriculas/:id')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Detalhar matrícula com documentos' })
  @ApiResponse({ status: 200, type: MatriculaDetalheResponseDto })
  @ApiResponse({ status: 400, description: 'ID inválido' })
  @ApiResponse({ status: 404, description: 'Matrícula não encontrada' })
  buscarPorId(@Param('id') id: string): Promise<MatriculaDetalheResponseDto> {
    return this.matriculaService.buscarPorId(id);
  }

  @Post('matriculas/:id/parecer-secretaria')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.SECRETARIA, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registrar parecer da Secretaria sobre a documentação' })
  @ApiResponse({ status: 201, type: ParecerSecretariaResponseDto })
  @ApiResponse({ status: 400, description: 'ID ou corpo inválido' })
  @ApiResponse({ status: 404, description: 'Matrícula não encontrada' })
  @ApiResponse({ status: 409, description: 'Matrícula não está PENDENTE ou AGUARDANDO_COORDENADOR' })
  registrarParecerSecretaria(
    @Param('id') id: string,
    @GetUser('id') usuarioId: string,
    @Body() dto: ParecerSecretariaDto,
  ): Promise<ParecerSecretariaResponseDto> {
    return this.matriculaService.registrarParecerSecretaria(id, usuarioId, dto);
  }

  @Post('matriculas/:id/decisao-coordenador')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registrar decisão do Coordenador (aprovar ou rejeitar)' })
  @ApiResponse({ status: 201, type: DecisaoCoordenadorResponseDto })
  @ApiResponse({ status: 400, description: 'ID ou corpo inválido' })
  @ApiResponse({ status: 404, description: 'Matrícula não encontrada' })
  @ApiResponse({ status: 409, description: 'Matrícula não está PENDENTE ou AGUARDANDO_COORDENADOR' })
  registrarDecisaoCoordenador(
    @Param('id') id: string,
    @GetUser('id') usuarioId: string,
    @Body() dto: DecisaoCoordenadorDto,
  ): Promise<DecisaoCoordenadorResponseDto> {
    return this.matriculaService.registrarDecisaoCoordenador(id, usuarioId, dto);
  }

  @Patch('matriculas/:id/etapa')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Corrigir a etapa da matrícula (e da turma do catequizando, quando houver)' })
  @ApiResponse({ status: 400, description: 'Etapa/turma inválida, turma de outra etapa ou etapa igual à atual' })
  @ApiResponse({ status: 404, description: 'Matrícula não encontrada' })
  corrigirEtapa(@Param('id') id: string, @GetUser('id') usuarioId: string, @Body() dto: CorrigirEtapaDto) {
    return this.matriculaService.corrigirEtapa(id, usuarioId, dto);
  }

  @Post('matriculas/:id/notificacao-aprovacao')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reenviar e-mail de aprovação de matrícula' })
  notificarAprovacao(@Param('id') id: string) {
    return this.matriculaService.enviarNotificacaoAprovacao(id);
  }

  @Post('matriculas')
  @Public()
  @UseGuards(MatriculaPeriodoGuard)
  @ApiOperation({ summary: 'Enviar matrícula' })
  @ApiResponse({ status: 201, description: 'Matrícula criada com status PENDENTE' })
  @ApiResponse({ status: 400, description: 'Dados inválidos ou etapa inexistente ou inativa' })
  @UseInterceptors(
    FileFieldsInterceptor(
      Object.values(TipoDocumento).map((name) => ({ name, maxCount: 1 })),
      { limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 3 } },
    ),
  )
  criar(@Body() dto: CreateMatriculaDto, @UploadedFiles() files: MatriculaFiles) {
    return this.matriculaService.criar(dto, files);
  }
}
