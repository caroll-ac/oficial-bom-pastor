import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { DocumentoController } from './documento.controller';
import { DocumentoService } from './documento.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Module({
  imports: [PrismaModule],
  controllers: [DocumentoController],
  providers: [DocumentoService, S3StorageService],
  exports: [DocumentoService],
})
export class DocumentoModule {}
