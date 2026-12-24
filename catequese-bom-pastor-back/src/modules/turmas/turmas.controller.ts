import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TurmasService } from './turmas.service';
import { CreateTurmaDto, UpdateTurmaDto } from './dto/turma.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';

@ApiTags('turmas')
@Controller('turmas')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TurmasController {
  constructor(private readonly turmasService: TurmasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar turmas (filtrado por perfil)' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  findAll(
    @GetUser('id') userId: string,
    @GetUser('role') userRole: UserRole,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @GetUser('perfis') perfis?: UserRole[],
  ) {
    return this.turmasService.findAll(
      limit ? parseInt(limit) : 20,
      offset ? parseInt(offset) : 0,
      userRole,
      userId,
      perfis,
    );
  }

  @Post()
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
  @ApiOperation({ summary: 'Criar turma (Administrador e Coordenador)' })
  create(@Body() dto: CreateTurmaDto, @GetUser('id') userId: string, @GetUser('role') role: UserRole) {
    return this.turmasService.create(dto, userId, role);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar turma por ID (com validação de acesso)' })
  findOne(
    @Param('id') id: string,
    @GetUser('id') userId: string,
    @GetUser('role') userRole: UserRole,
    @GetUser('perfis') perfis?: UserRole[],
  ) {
    return this.turmasService.findOne(id, userRole, userId, perfis);
  }

  @Patch(':id')
  @Roles(USER_ROLES.ADMINISTRADOR, USER_ROLES.COORDENADOR)
  @ApiOperation({ summary: 'Atualizar turma (Administrador e Coordenador)' })
  update(@Param('id') id: string, @Body() dto: UpdateTurmaDto, @GetUser('role') role: UserRole) {
    return this.turmasService.update(id, dto, role);
  }

  @Delete(':id')
  @Roles(USER_ROLES.ADMINISTRADOR)
  @ApiOperation({ summary: 'Inativar turma (soft delete via ativa=false)' })
  remove(@Param('id') id: string, @GetUser('role') role: UserRole) {
    return this.turmasService.remove(id, role);
  }

  @Get(':id/catequizandos')
  @ApiOperation({ summary: 'Listar catequizandos da turma (com validação de acesso)' })
  getCatequizandos(
    @Param('id') id: string,
    @GetUser('id') userId: string,
    @GetUser('role') userRole: UserRole,
    @GetUser('perfis') perfis?: UserRole[],
  ) {
    return this.turmasService.getCatequizandos(id, userRole, userId, perfis);
  }
}
