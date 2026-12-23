import { Module } from '@nestjs/common';
import { FrequenciaService } from './frequencia.service';
import { FrequenciaController } from './frequencia.controller';
import { ConfiguracaoFrequenciaController } from './configuracao-frequencia.controller';
import { ConfiguracaoFrequenciaService } from './configuracao-frequencia.service';
import { PrismaModule } from '../../common/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [FrequenciaService, ConfiguracaoFrequenciaService],
  controllers: [FrequenciaController, ConfiguracaoFrequenciaController],
  exports: [FrequenciaService],
})
export class FrequenciaModule {}
