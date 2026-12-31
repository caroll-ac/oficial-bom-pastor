import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ConfiguracaoFrequenciaService } from './configuracao-frequencia.service';
import { AtualizarConfiguracaoFrequenciaDto } from './dto/configuracao-frequencia.dto';

@ApiTags('configuracoes')
@ApiBearerAuth('bearer')
@Controller('configuracoes/frequencia')
export class ConfiguracaoFrequenciaController {
  constructor(private readonly service: ConfiguracaoFrequenciaService) {}

  @Get()
  @Roles('ADMINISTRADOR', 'COORDENADOR')
  @ApiOperation({ summary: 'Consultar a configuração dos alertas de frequência' })
  obter() {
    return this.service.obter();
  }

  @Put()
  @Roles('ADMINISTRADOR')
  @ApiOperation({ summary: 'Alterar a configuração dos alertas de frequência (somente Administrador)' })
  atualizar(@GetUser('id') usuarioId: string, @Body() dto: AtualizarConfiguracaoFrequenciaDto) {
    return this.service.atualizar(usuarioId, dto);
  }
}
