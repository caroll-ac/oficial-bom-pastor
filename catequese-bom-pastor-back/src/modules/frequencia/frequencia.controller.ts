import { Controller, Get, Post, Patch, Param, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FrequenciaService } from './frequencia.service';
import { RegistrarFrequenciaDto, AtualizarFrequenciaDto } from './dto/frequencia.dto';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { UserRole } from '../../common/constants/user-roles';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('frequencia')
@ApiBearerAuth('bearer')
@Controller('frequencia')
export class FrequenciaController {
  constructor(private readonly service: FrequenciaService) {}

  @Get('encontros')
  @Roles('CATEQUISTA')
  @ApiOperation({ summary: 'Listar encontros para registrar frequência' })
  listarEncontros(
    @GetUser('id') usuarioId: string,
    @Query('turmaId') turmaId?: string,
    @Query('limit') limit: number = 20,
    @Query('offset') offset: number = 0,
  ) {
    return this.service.listarEncontros(usuarioId, turmaId, limit, offset);
  }

  @Post('registrar')
  @Roles('CATEQUISTA')
  @ApiOperation({ summary: 'Registrar frequência de um encontro' })
  registrarFrequencia(@GetUser('id') usuarioId: string, @Body() dto: RegistrarFrequenciaDto) {
    return this.service.registrarFrequencia(usuarioId, dto);
  }

  @Get('acompanhamento')
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Alertas de frequência para o Dashboard da coordenação' })
  acompanhamento(@GetUser('role') role: UserRole) {
    return this.service.acompanhamento(role);
  }

  @Get('turma/:turmaId/registros')
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  listarRegistrosTurma(
    @Param('turmaId') turmaId: string,
    @GetUser('role') role: UserRole,
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    return this.service.listarRegistrosTurma(turmaId, role, limit, offset);
  }

  @Get('turma/:turmaId/estatisticas')
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  estatisticasTurma(@Param('turmaId') turmaId: string, @GetUser('role') role: UserRole) {
    return this.service.estatisticasTurma(turmaId, role);
  }

  @Get('turma/:turmaId')
  @Roles('COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Listar frequência por turma' })
  listarFrequenciaTurma(
    @Param('turmaId') turmaId: string,
    @GetUser('role') role: UserRole,
    @Query('limit') limit: number = 20,
    @Query('offset') offset: number = 0,
  ) {
    return this.service.listarFrequenciaTurma(turmaId, role, limit, offset);
  }

  @Get('catequizando/:catequizandoId')
  @Roles('COORDENADOR', 'ADMINISTRADOR', 'RESPONSAVEL')
  @ApiOperation({ summary: 'Listar frequência de um catequizando' })
  listarFrequenciaCatequizando(
    @Param('catequizandoId') catequizandoId: string,
    @GetUser('role') role: UserRole,
    @GetUser('id') usuarioId: string,
    @Query('turmaId') turmaId?: string,
    @Query('limit') limit: number = 20,
    @Query('offset') offset: number = 0,
  ) {
    return this.service.listarFrequenciaCatequizando(catequizandoId, role, usuarioId, turmaId, limit, offset);
  }

  @Patch(':frequenciaId')
  @Roles('CATEQUISTA', 'COORDENADOR', 'ADMINISTRADOR')
  @ApiOperation({ summary: 'Atualizar frequência' })
  atualizarFrequencia(
    @Param('frequenciaId') frequenciaId: string,
    @GetUser('role') role: UserRole,
    @GetUser('id') usuarioId: string,
    @Body() dto: AtualizarFrequenciaDto,
  ) {
    return this.service.atualizarFrequencia(frequenciaId, role, usuarioId, dto);
  }
}
