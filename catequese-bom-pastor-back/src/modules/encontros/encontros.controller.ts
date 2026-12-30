import { Controller, Get, Post, Patch, Delete, Param, Body, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { EncontrosService } from './encontros.service';
import { CriarEncontroDto, AtualizarEncontroDto, CancelarEncontroDto } from './dto/encontro.dto';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { UserRole } from '../../common/constants/user-roles';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Encontros Catequéticos')
@ApiBearerAuth('bearer')
@Controller('encontros')
export class EncontrosController {
  constructor(private encontrosService: EncontrosService) {}

  @Get()
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL')
  @ApiOperation({ summary: 'Listar encontros com filtros' })
  @ApiResponse({
    status: 200,
    description: 'Lista de encontros paginada',
    example: {
      total: 10,
      encontros: [
        {
          id: '1',
          turmaId: '1',
          conteudoId: '1',
          data: '2024-02-15T14:30:00Z',
          tema: 'Introdução ao Evangelho',
          observacoes: 'Discussão interativa',
          turma: { id: '1', nome: 'Turma A' },
          totalParticipantes: 25,
        },
      ],
    },
  })
  async listarEncontros(
    @GetUser('id') usuarioId: string,
    @GetUser('role') role: UserRole,
    @Query('turmaId') turmaId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('page') page?: string,
  ) {
    return this.encontrosService.listarEncontros(usuarioId, role, turmaId, limit, offset, page);
  }

  @Get('estatisticas')
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL')
  @ApiOperation({ summary: 'Obter estatísticas de encontros' })
  @ApiResponse({
    status: 200,
    description: 'Estatísticas de encontros',
    example: {
      totalEncontros: 50,
      encontrosMes: 8,
      participacaoMedia: 85,
    },
  })
  async obterEstatisticas(@GetUser('id') usuarioId: string, @GetUser('role') role: UserRole) {
    return this.encontrosService.obterEstatisticas(role, usuarioId);
  }

  @Get('conteudos')
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Listar conteúdos disponíveis para criar encontros' })
  async listarConteudos(@GetUser('id') usuarioId: string, @GetUser('role') role: UserRole) {
    return this.encontrosService.listarConteudos(usuarioId, role);
  }

  @Get(':id')
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL')
  @ApiOperation({ summary: 'Obter detalhes de um encontro' })
  @ApiResponse({
    status: 200,
    description: 'Detalhes do encontro',
  })
  @ApiResponse({ status: 404, description: 'Encontro não encontrado' })
  async obterEncontro(@GetUser('id') usuarioId: string, @GetUser('role') role: UserRole, @Param('id') id: string) {
    return this.encontrosService.obterEncontro(id, usuarioId, role);
  }

  @Post()
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Criar novo encontro (coordenação e administração)' })
  @ApiResponse({
    status: 201,
    description: 'Encontro criado com sucesso',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão' })
  async criarEncontro(
    @GetUser('id') usuarioId: string,
    @GetUser('role') role: UserRole,
    @Body() dto: CriarEncontroDto,
  ) {
    return this.encontrosService.criarEncontro(usuarioId, role, dto);
  }

  @Patch(':id')
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({
    summary: 'Atualizar encontro',
    description:
      'Catequista: só turma vinculada e apenas data e observações (tema e conteúdo são da coordenação); com chamada registrada não altera a data. Encontro cancelado não é editável.',
  })
  @ApiResponse({
    status: 200,
    description: 'Encontro atualizado com sucesso',
  })
  @ApiResponse({ status: 404, description: 'Encontro não encontrado' })
  async atualizarEncontro(
    @GetUser('id') usuarioId: string,
    @GetUser('role') role: UserRole,
    @Param('id') id: string,
    @Body() dto: AtualizarEncontroDto,
  ) {
    return this.encontrosService.atualizarEncontro(id, usuarioId, role, dto);
  }

  @Delete(':id')
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Cancelar encontro' })
  @ApiResponse({
    status: 200,
    description: 'Encontro cancelado com sucesso',
  })
  @ApiResponse({ status: 404, description: 'Encontro não encontrado' })
  async cancelarEncontro(
    @GetUser('id') usuarioId: string,
    @GetUser('role') role: UserRole,
    @Param('id') id: string,
    @Body() dto: CancelarEncontroDto,
  ) {
    return this.encontrosService.cancelarEncontro(id, usuarioId, role, dto);
  }
}
