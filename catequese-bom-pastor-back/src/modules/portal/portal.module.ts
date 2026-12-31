import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { MercadoPagoClient } from './mercado-pago.client';
import { PortalGestaoController } from './portal-gestao.controller';
import { PortalConteudoService } from './portal-conteudo.service';
import { PortalPagamentosService } from './portal-pagamentos.service';
import { PortalPublicoController } from './portal.controller';

@Module({
  imports: [ConfigModule],
  controllers: [PortalPublicoController, PortalGestaoController],
  providers: [PortalConteudoService, PortalPagamentosService, MercadoPagoClient, S3StorageService],
})
export class PortalModule {}
