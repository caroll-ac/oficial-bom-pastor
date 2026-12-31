import { Controller, Get, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { traduzirErroVinculo } from './vinculo-turma.errors';
import { VinculoTurmaExceptionFilter } from './vinculo-turma.filter';

// Texto no formato em que o Prisma repassa um erro levantado por trigger do PostgreSQL (SQLSTATE CT001).
const erroDoBanco = (mensagem: string) =>
  Object.assign(
    new Error(
      `Invalid \`prisma.catequizando.updateMany()\` invocation:\n\nError occurred during query execution:\nConnectorError(ConnectorError { kind: QueryError(PostgresError { code: "CT001", message: "${mensagem}", severity: "ERROR" }) })`,
    ),
    { name: 'PrismaClientUnknownRequestError' },
  );

describe('Erros de consistência do histórico de vínculos → 409', () => {
  it('traduz a violação CT001 com a mensagem compreensível do banco', () => {
    const e = traduzirErroVinculo(
      erroDoBanco(
        'VINCULO_TURMA_INCONSISTENTE: o catequizando já possui vínculo aberto. Encerre o vínculo atual antes.',
      ),
    );
    expect(e?.getStatus()).toBe(409);
    expect(e?.message).toBe('o catequizando já possui vínculo aberto. Encerre o vínculo atual antes.');
  });

  it('mensagem vazia usa um texto padrão; erros comuns não são traduzidos', () => {
    expect(traduzirErroVinculo(erroDoBanco('VINCULO_TURMA_INCONSISTENTE:'))?.message).toMatch(/Atualize a página/);
    expect(traduzirErroVinculo(new Error('connection refused'))).toBeNull();
    expect(traduzirErroVinculo('texto')).toBeNull();
    expect(traduzirErroVinculo(null)).toBeNull();
  });

  describe('filtro global (HTTP)', () => {
    let app: INestApplication;
    @Controller('t')
    class Falhas {
      @Get('trigger') trigger() {
        throw erroDoBanco(
          'VINCULO_TURMA_INCONSISTENTE: a turma atual do catequizando 5 (2) não corresponde ao seu vínculo histórico aberto (3).',
        );
      }
      @Get('outro') outro() {
        throw new Error('relation "x" does not exist');
      }
    }
    beforeAll(async () => {
      const m = await Test.createTestingModule({
        controllers: [Falhas],
        providers: [{ provide: APP_FILTER, useClass: VinculoTurmaExceptionFilter }],
      }).compile();
      app = m.createNestApplication();
      await app.init();
    });
    afterAll(() => app.close());

    it('violação do histórico → 409 com mensagem', async () => {
      const r = await request(app.getHttpServer()).get('/t/trigger').expect(409);
      expect(r.body.message).toMatch(/não corresponde ao seu vínculo histórico/);
    });

    it('qualquer outro erro continua 500 (nada é mascarado)', async () => {
      await request(app.getHttpServer()).get('/t/outro').expect(500);
    });
  });
});
