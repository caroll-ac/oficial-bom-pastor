import { Module } from '@nestjs/common';
import { VinculoTurmaService } from './vinculo-turma.service';

@Module({ providers: [VinculoTurmaService], exports: [VinculoTurmaService] })
export class VinculoTurmaModule {}
