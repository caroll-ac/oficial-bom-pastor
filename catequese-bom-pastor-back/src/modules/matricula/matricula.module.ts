import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { MatriculaController } from './matricula.controller';
import { MatriculaService } from './matricula.service';
import { AuthModule } from '../auth/auth.module';
import { MailerModule } from '../../common/mailer/mailer.module';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { VinculoTurmaModule } from '../vinculos-turma/vinculo-turma.module';

@Module({
  imports: [PrismaModule, ConfigModule, AuthModule, MailerModule, VinculoTurmaModule],
  controllers: [MatriculaController],
  providers: [MatriculaService, S3StorageService],
})
export class MatriculaModule {}
