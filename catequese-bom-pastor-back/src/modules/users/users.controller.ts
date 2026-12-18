import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { USER_ROLES } from '../../common/constants/user-roles';
import { EQUIPE, UsersService } from './users.service';

class CriarUsuarioDto {
  @IsString() @MinLength(2) @MaxLength(150) nome: string;
  @IsEmail() @MaxLength(254) email: string;
  @IsOptional() @IsString() @MaxLength(20) telefone?: string;
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(4) @ArrayUnique() @IsIn(EQUIPE, { each: true }) perfis: string[];
}

class AlterarUsuarioDto {
  @IsBoolean() ativo: boolean;
  @IsArray() @ArrayMaxSize(4) @ArrayUnique() @IsIn(EQUIPE, { each: true }) perfis: string[];
}

@Controller('administracao/usuarios')
@Roles(USER_ROLES.ADMINISTRADOR)
export class UsersController {
  constructor(private readonly users: UsersService) {}
  @Get() listar() {
    return this.users.listar();
  }
  @Post() criar(@Body() dto: CriarUsuarioDto) {
    return this.users.criar(dto);
  }
  @Patch(':id/acesso') alterar(@GetUser('id') admin: string, @Param('id') id: string, @Body() dto: AlterarUsuarioDto) {
    return this.users.alterar(admin, id, dto);
  }
  @Post(':id/convite') convite(@Param('id') id: string) {
    return this.users.convidar(id);
  }
}
