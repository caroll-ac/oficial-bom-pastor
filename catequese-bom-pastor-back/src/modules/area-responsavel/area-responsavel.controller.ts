import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { USER_ROLES, UserRole } from '../../common/constants/user-roles';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { AreaResponsavelService } from './area-responsavel.service';

type UsuarioAutenticado = { id: string; perfis: UserRole[] };

class NovaMensagemDto {
  @IsString()
  @Matches(/^[1-9]\d{0,18}$/)
  destinatarioId: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  texto: string;
}

@Controller('cronograma')
export class AgendaResponsavelController {
  constructor(private readonly service: AreaResponsavelService) {}

  @Get('eventos/publicos')
  @Public()
  eventosPublicos() {
    return this.service.eventosPublicos();
  }

  @Get('eventos')
  @Roles(USER_ROLES.RESPONSAVEL)
  eventos(@GetUser('id') usuarioId: string) {
    return this.service.eventos(usuarioId);
  }
}

@Controller('comunicacao')
@Roles(
  USER_ROLES.RESPONSAVEL,
  USER_ROLES.CATEQUISTA,
  USER_ROLES.ADMINISTRADOR,
  USER_ROLES.COORDENADOR,
  USER_ROLES.SECRETARIA,
)
export class ComunicacaoV1Controller {
  constructor(private readonly service: AreaResponsavelService) {}

  @Get('recipients')
  contatos(@GetUser() usuario: UsuarioAutenticado) {
    return this.service.contatos(usuario);
  }

  @Get('messages')
  mensagens(@GetUser('id') usuarioId: string, @Query('page') pagina?: string) {
    return this.service.mensagens(usuarioId, pagina);
  }

  @Get('unread-count')
  naoLidas(@GetUser('id') usuarioId: string) {
    return this.service.naoLidas(usuarioId);
  }

  @Post('send')
  enviar(@GetUser() usuario: UsuarioAutenticado, @Body() dto: NovaMensagemDto) {
    return this.service.enviar(usuario, dto.destinatarioId, dto.texto);
  }

  @Patch('messages/:id/read')
  marcarLida(@GetUser('id') usuarioId: string, @Param('id') id: string) {
    return this.service.marcarLida(usuarioId, id);
  }
}
