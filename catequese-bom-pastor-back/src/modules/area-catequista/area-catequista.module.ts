import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import {
  AdministracaoConteudoController,
  AdministracaoTurmaController,
  AdministracaoEventoController,
  AreaCatequistaController,
} from './area-catequista.controller';
import { EncontrosModule } from '../encontros/encontros.module';
import { FrequenciaModule } from '../frequencia/frequencia.module';
import { AreaCatequistaService } from './area-catequista.service';
import { VinculoTurmaModule } from '../vinculos-turma/vinculo-turma.module';

@Module({
  imports: [PrismaModule, EncontrosModule, FrequenciaModule, VinculoTurmaModule],
  controllers: [
    AreaCatequistaController,
    AdministracaoConteudoController,
    AdministracaoTurmaController,
    AdministracaoEventoController,
  ],
  providers: [AreaCatequistaService, S3StorageService],
})
export class AreaCatequistaModule {}
