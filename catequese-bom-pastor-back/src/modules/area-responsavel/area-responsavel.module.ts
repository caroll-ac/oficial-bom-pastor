import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AgendaResponsavelController, ComunicacaoV1Controller } from './area-responsavel.controller';
import { AreaResponsavelService } from './area-responsavel.service';

@Module({
  imports: [PrismaModule],
  controllers: [AgendaResponsavelController, ComunicacaoV1Controller],
  providers: [AreaResponsavelService],
})
export class AreaResponsavelModule {}
