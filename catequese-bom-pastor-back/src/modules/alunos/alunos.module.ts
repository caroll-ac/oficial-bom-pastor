import { Module } from '@nestjs/common';
import { CatequizandosService } from './alunos.service';
import { CatequizandosController } from './alunos.controller';
import { DocumentoModule } from '../documento/documento.module';
import { VinculoTurmaModule } from '../vinculos-turma/vinculo-turma.module';

@Module({
  imports: [DocumentoModule, VinculoTurmaModule],
  controllers: [CatequizandosController],
  providers: [CatequizandosService],
  exports: [CatequizandosService],
})
export class CatequizandosModule {}
