import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import {
  AdministracaoConteudoController,
  AdministracaoTurmaController,
  AreaCatequistaController,
} from './area-catequista.controller';
import { AreaCatequistaService } from './area-catequista.service';

@Module({
  imports: [PrismaModule],
  controllers: [AreaCatequistaController, AdministracaoConteudoController, AdministracaoTurmaController],
  providers: [AreaCatequistaService, S3StorageService],
})
export class AreaCatequistaModule {}
