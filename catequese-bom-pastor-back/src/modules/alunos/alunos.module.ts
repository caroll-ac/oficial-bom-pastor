import { Module } from '@nestjs/common';
import { CatequizandosService } from './alunos.service';
import { CatequizandosController } from './alunos.controller';
import { DocumentoModule } from '../documento/documento.module';

@Module({
  imports: [DocumentoModule],
  controllers: [CatequizandosController],
  providers: [CatequizandosService],
  exports: [CatequizandosService],
})
export class CatequizandosModule {}
