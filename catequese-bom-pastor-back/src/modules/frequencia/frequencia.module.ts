import { Module } from '@nestjs/common';
import { FrequenciaService } from './frequencia.service';
import { FrequenciaController } from './frequencia.controller';
import { PrismaModule } from '../../common/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [FrequenciaService],
  controllers: [FrequenciaController],
  exports: [FrequenciaService],
})
export class FrequenciaModule {}
