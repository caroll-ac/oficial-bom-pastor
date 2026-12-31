import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { MailerService } from '../src/common/mailer/mailer.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { S3StorageService } from '../src/common/storage/s3-storage.service';
import { assertBancoE2E, assertConectadoAoBancoE2E } from './support/banco-e2e';

// Este e2e grava no banco. Só roda com TEST_DATABASE_URL e somente no banco descartável de e2e (catequese_e2e_temp).
const databaseUrl = process.env.TEST_DATABASE_URL;
// TEST_DATABASE_URL é obrigatória: sem ela a suíte FALHA (não é ignorada) e nenhum banco é tocado.

type SentMail = { to: string[]; subject: string; text: string };

describe('Matrícula, conta do responsável e rematrícula (banco de e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let periodoMatriculaOriginal: { ativo: boolean; dataAbertura: Date | null; dataEncerramento: Date | null } | null = null;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = 'Senha-E2E-Segura-1!';
  const newPassword = 'Responsavel-E2E-9!';
  const email = (name: string) => `${name}-${suffix}@example.invalid`;
  const parentEmail = email('responsavel');
  const otherEmail = email('outro');
  const staff = {
    admin: { email: email('admin'), perfil: 'ADMINISTRADOR' },
    secretaria: { email: email('secretaria'), perfil: 'SECRETARIA' },
    coordenador: { email: email('coordenador'), perfil: 'COORDENADOR' },
  };
  const tokens: Record<string, string> = {};
  const mails: SentMail[] = [];
  const stored = new Set<string>();
  const createdUserEmails = [parentEmail, otherEmail, ...Object.values(staff).map((item) => item.email)];
  let originalPeriod: Date | null = null;
  let hadPeriodRow = false;
  let etapaId: string;
  let matriculaId: string;
  let childId: string;
  let secondChildId: string;
  let renewalId: string;
  const year = new Date().getFullYear();
  const http = () => app.getHttpServer();
  const bearer = (token: string) => `Bearer ${token}`;
  const pdf = (name: string) => ({ filename: name, contentType: 'application/pdf' });

  const login = async (userEmail: string, userPassword: string) => {
    const response = await request(http()).post('/api/auth/login').send({ email: userEmail, senha: userPassword });
    expect([200, 201]).toContain(response.status);
    return response.body.accessToken as string;
  };

  const renewalRequest = (token: string, childIdValue: string, withDocuments: boolean) => {
    const req = request(http())
      .post('/api/renovacoes')
      .set('Authorization', bearer(token))
      .field('catequizandoId', childIdValue)
      .field('ano', String(year))
      .attach('comprovantePix', Buffer.from('pix'), pdf('pix.pdf'));
    return withDocuments
      ? req
          .attach('certificadoBatismo', Buffer.from('batismo'), pdf('batismo.pdf'))
          .attach('comprovanteEndereco', Buffer.from('endereco'), pdf('endereco.pdf'))
          .attach('certidaoNascimento', Buffer.from('nascimento'), pdf('nascimento.pdf'))
      : req;
  };

  beforeAll(async () => {
    assertBancoE2E(databaseUrl);
    process.env.DATABASE_URL = databaseUrl; // só a URL validada; o valor anterior de DATABASE_URL nunca é usado
    process.env.JWT_SECRET = 'test-secret-for-isolated-e2e';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-isolated-e2e';
    delete process.env.DISABLE_AUTH;

    // Somente serviços externos são substituídos (S3 e SMTP). Autenticação, guards e banco são os reais.
    const module = await Test.createTestingModule({ imports: [AppModule] })
      // O Prisma recebe explicitamente a URL validada, sem depender do ambiente nem de .env.
      .overrideProvider(PrismaService)
      .useFactory({ factory: () => new PrismaService({ datasourceUrl: databaseUrl }) })
      .overrideProvider(S3StorageService)
      .useValue({
        uploadPrivateBufferDocument: async (_buffer: Buffer, _mime: string, folder: string, label: string) => {
          const key = `${folder}/${suffix}-${label}-${stored.size}`;
          stored.add(key);
          return key;
        },
        uploadBufferDocument: async (_buffer: Buffer, _mime: string, folder: string, label: string) => {
          const key = `${folder}/${suffix}-${label}-${stored.size}`;
          stored.add(key);
          return { key, url: `https://storage.invalid/${key}` };
        },
        getPrivateFileUrl: async (key: string) => `https://storage.invalid/${key}`,
        getStoredFileUrl: async (key: string) => `https://storage.invalid/${key}`,
        deleteObject: async (key: string) => {
          stored.delete(key);
        },
      })
      .overrideProvider(MailerService)
      .useValue({
        sendMail: async (mail: SentMail) => {
          mails.push(mail);
          return { skipped: false };
        },
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    await assertConectadoAoBancoE2E(prisma);

    // A matrícula pública só aceita novos envios dentro do período; abre apenas durante este teste (banco e2e).
    periodoMatriculaOriginal = await prisma.matriculaPeriodo.findUnique({ where: { id: 1 } });
    await prisma.matriculaPeriodo.upsert({
      where: { id: 1 },
      create: { id: 1, ativo: true },
      update: { ativo: true, dataAbertura: null, dataEncerramento: null },
    });

    const period = await prisma.renovacaoConfiguracao.findUnique({ where: { id: 1 } });
    hadPeriodRow = Boolean(period);
    originalPeriod = period?.dataLiberacao ?? null;

    const passwordHash = await bcrypt.hash(password, 4);
    for (const nome of ['ADMINISTRADOR', 'SECRETARIA', 'COORDENADOR', 'RESPONSAVEL']) {
      await prisma.perfil.upsert({ where: { nome }, create: { nome }, update: {} });
    }
    const perfil = async (nome: string) => (await prisma.perfil.findUniqueOrThrow({ where: { nome } })).id;
    for (const [key, item] of Object.entries(staff)) {
      await prisma.usuario.create({
        data: {
          nome: `E2E ${key}`,
          email: item.email,
          senha: passwordHash,
          ativo: true,
          primeiroAcesso: false,
          perfis: { create: { perfilId: await perfil(item.perfil) } },
        },
      });
    }
    await prisma.usuario.create({
      data: {
        nome: 'Outro responsável E2E',
        email: otherEmail,
        senha: passwordHash,
        ativo: true,
        primeiroAcesso: false,
        perfis: { create: { perfilId: await perfil('RESPONSAVEL') } },
        responsavel: { create: { cpf: '00000000002', parentesco: 'Mãe' } },
      },
    });
    const etapa = await prisma.etapaCatequetica.create({
      data: { nome: `Etapa E2E ${suffix}`, ordem: 9999, ativa: true },
    });
    etapaId = etapa.id.toString();

    for (const [key, item] of Object.entries(staff)) tokens[key] = await login(item.email, password);
    tokens.other = await login(otherEmail, password);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        const where = { email: { in: createdUserEmails } };
        await prisma.renovacao.deleteMany({ where: { responsavel: { usuario: where } } });
        await prisma.catequizando.deleteMany({ where: { responsavel: { usuario: where } } });
        await prisma.matricula.deleteMany({ where: { responsavelEmail: parentEmail } });
        await prisma.usuario.deleteMany({ where });
        if (etapaId) await prisma.etapaCatequetica.deleteMany({ where: { id: BigInt(etapaId) } });
        if (periodoMatriculaOriginal) {
          const { ativo, dataAbertura, dataEncerramento } = periodoMatriculaOriginal;
          await prisma.matriculaPeriodo.update({ where: { id: 1 }, data: { ativo, dataAbertura, dataEncerramento } });
        } else {
          await prisma.matriculaPeriodo.deleteMany({ where: { id: 1 } });
        }
        if (hadPeriodRow || originalPeriod) {
          await prisma.renovacaoConfiguracao.upsert({
            where: { id: 1 },
            create: { id: 1, dataLiberacao: originalPeriod },
            update: { dataLiberacao: originalPeriod },
          });
        } else {
          await prisma.renovacaoConfiguracao.deleteMany({ where: { id: 1 } });
        }
      }
    } finally {
      if (app) await app.close();
    }
  });

  it('recebe a matrícula pública com documentos e a apresenta à equipe autorizada', async () => {
    const documentos = JSON.stringify([
      { nomeArquivo: 'batismo.pdf', tipoDocumento: 'CERTIFICADO_BATISMO' },
      { nomeArquivo: 'endereco.pdf', tipoDocumento: 'COMPROVANTE_ENDERECO' },
      { nomeArquivo: 'nascimento.pdf', tipoDocumento: 'CERTIDAO_NASCIMENTO' },
    ]);
    const submit = () =>
      request(http())
        .post('/api/matriculas')
        .field('responsavelNome', 'Responsável E2E')
        .field('responsavelCpf', '00000000001')
        .field('responsavelParentesco', 'Mãe')
        .field('responsavelDataNascimento', '1985-04-10')
        .field('responsavelTelefone', '11999999999')
        .field('responsavelWhatsapp', '11999999999')
        .field('responsavelEmail', parentEmail)
        .field('catequizandoNome', 'Criança E2E')
        .field('catequizandoDataNascimento', '2015-05-12')
        .field('catequizandoEndereco', 'Rua de Teste, 1')
        .field('catequizandoTelefoneEmergencia', '11988888888')
        .field('etapaId', etapaId)
        .field('documentos', documentos);

    // Sem arquivos correspondentes aos documentos informados a matrícula é recusada e nada é gravado.
    await submit().expect(400);
    expect(await prisma.matricula.count({ where: { responsavelEmail: parentEmail } })).toBe(0);

    const created = await submit()
      .attach('CERTIFICADO_BATISMO', Buffer.from('batismo'), pdf('batismo.pdf'))
      .attach('COMPROVANTE_ENDERECO', Buffer.from('endereco'), pdf('endereco.pdf'))
      .attach('CERTIDAO_NASCIMENTO', Buffer.from('nascimento'), pdf('nascimento.pdf'))
      .expect(201);
    expect(created.body.status).toBe('PENDENTE');
    matriculaId = created.body.id;

    await request(http()).get('/api/matriculas').expect(401);
    await request(http()).get('/api/matriculas').set('Authorization', bearer(tokens.other)).expect(403);
    const detail = await request(http())
      .get(`/api/matriculas/${matriculaId}`)
      .set('Authorization', bearer(tokens.secretaria))
      .expect(200);
    expect(detail.body).toMatchObject({ protocolo: matriculaId, status: 'PENDENTE' });
    expect(detail.body.documentos).toHaveLength(3);
    expect(detail.body.documentos.every((item: { arquivoDisponivel: boolean }) => item.arquivoDisponivel)).toBe(true);
  });

  it('exige parecer da Secretaria por perfil e cria a conta apenas na aprovação do Coordenador', async () => {
    const secretaria = bearer(tokens.secretaria);
    const coordenador = bearer(tokens.coordenador);
    const parecer = { resultado: 'DOCUMENTACAO_OK', parecer: 'Documentação conferida' };
    await request(http()).post(`/api/matriculas/${matriculaId}/parecer-secretaria`).send(parecer).expect(401);
    await request(http())
      .post(`/api/matriculas/${matriculaId}/parecer-secretaria`)
      .set('Authorization', bearer(tokens.other))
      .send(parecer)
      .expect(403);
    await request(http())
      .post(`/api/matriculas/${matriculaId}/parecer-secretaria`)
      .set('Authorization', secretaria)
      .send(parecer)
      .expect(201);

    const decisao = { resultado: 'APROVADA', parecer: 'Aprovada pela coordenação' };
    await request(http())
      .post(`/api/matriculas/${matriculaId}/decisao-coordenador`)
      .set('Authorization', secretaria)
      .send(decisao)
      .expect(403);
    expect(await prisma.usuario.count({ where: { email: parentEmail } })).toBe(0);

    const approved = await request(http())
      .post(`/api/matriculas/${matriculaId}/decisao-coordenador`)
      .set('Authorization', coordenador)
      .send(decisao)
      .expect(201);
    expect(approved.body).toMatchObject({ status: 'APROVADA', emailEnviado: true });
    await request(http())
      .post(`/api/matriculas/${matriculaId}/decisao-coordenador`)
      .set('Authorization', coordenador)
      .send(decisao)
      .expect(409);

    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { email: parentEmail },
      include: { responsavel: true, perfis: { include: { perfil: true } } },
    });
    expect(usuario.primeiroAcesso).toBe(true);
    expect(usuario.perfis.map((item) => item.perfil.nome)).toEqual(['RESPONSAVEL']);
    const matricula = await prisma.matricula.findUniqueOrThrow({
      where: { id: BigInt(matriculaId) },
      include: { catequizando: true },
    });
    expect(matricula.responsavelId).toBe(usuario.responsavel?.id);
    expect(matricula.catequizando?.responsavelId).toBe(usuario.responsavel?.id);
    childId = (matricula.catequizando?.id as bigint).toString();
  });

  it('entrega o convite de primeiro acesso e libera o login só depois de definir a senha', async () => {
    await request(http()).post('/api/auth/login').send({ email: parentEmail, senha: password }).expect(401);
    const invite = mails.find((mail) => mail.to.includes(parentEmail) && /criar-senha\?token=/.test(mail.text));
    const token = invite?.text.match(/token=([0-9a-f]{64})/)?.[1];
    expect(token).toBeDefined();

    await request(http()).get('/api/auth/password-setup').query({ token }).expect(200);
    await request(http())
      .post('/api/auth/password-setup')
      .send({ token, senha: 'curta', confirmacao: 'curta' })
      .expect(400);
    const setup = await request(http())
      .post('/api/auth/password-setup')
      .send({ token, senha: newPassword, confirmacao: newPassword });
    expect([200, 201]).toContain(setup.status);
    // O convite é de uso único.
    await request(http())
      .post('/api/auth/password-setup')
      .send({ token, senha: newPassword, confirmacao: newPassword })
      .expect(400);

    tokens.parent = await login(parentEmail, newPassword);
    const mine = await request(http())
      .get('/api/matriculas/minhas')
      .set('Authorization', bearer(tokens.parent))
      .expect(200);
    expect(mine.body.map((item: { id: string }) => item.id)).toEqual([matriculaId]);
    const others = await request(http())
      .get('/api/matriculas/minhas')
      .set('Authorization', bearer(tokens.other))
      .expect(200);
    expect(others.body).toEqual([]);
  });

  it('respeita o período de rematrícula, a propriedade do catequizando e a decisão da equipe', async () => {
    const admin = bearer(tokens.admin);
    const parent = bearer(tokens.parent);
    await request(http()).delete('/api/renovacoes/periodo').set('Authorization', admin).expect(200);
    await request(http())
      .put('/api/renovacoes/periodo')
      .set('Authorization', parent)
      .send({ dataLiberacao: '2000-01-01' })
      .expect(403);
    await renewalRequest(tokens.parent, childId, true).expect(403);

    const opened = await request(http())
      .put('/api/renovacoes/periodo')
      .set('Authorization', admin)
      .send({ dataLiberacao: '2000-01-01' })
      .expect(200);
    expect(opened.body.aberta).toBe(true);

    const before = await request(http()).get('/api/renovacoes/me').set('Authorization', parent).expect(200);
    const child = before.body.catequizandos.find((item: { id: string }) => item.id === childId);
    expect(child.documentosFaltantes.sort()).toEqual([
      'certidaoNascimento',
      'certificadoBatismo',
      'comprovanteEndereco',
    ]);
    const otherChildren = await request(http())
      .get('/api/renovacoes/me')
      .set('Authorization', bearer(tokens.other))
      .expect(200);
    expect(otherChildren.body.catequizandos.some((item: { id: string }) => item.id === childId)).toBe(false);

    await renewalRequest(tokens.other, childId, true).expect(404);
    await renewalRequest(tokens.parent, childId, false).expect(400);
    const created = await renewalRequest(tokens.parent, childId, true).expect(201);
    expect(created.body.status).toBe('PENDING');
    renewalId = created.body.id;
    await renewalRequest(tokens.parent, childId, true).expect(409);

    await request(http()).get('/api/renovacoes').set('Authorization', parent).expect(403);
    const list = await request(http())
      .get('/api/renovacoes')
      .set('Authorization', bearer(tokens.secretaria))
      .expect(200);
    const entry = list.body.find((item: { id: string }) => item.id === renewalId);
    expect(entry.comprovanteUrl).toContain('storage.invalid');
    expect(entry.documentos.every((doc: { url: string | null }) => Boolean(doc.url))).toBe(true);

    await request(http())
      .patch(`/api/renovacoes/${renewalId}`)
      .set('Authorization', parent)
      .send({ status: 'APPROVED' })
      .expect(403);
    await request(http())
      .patch(`/api/renovacoes/${renewalId}`)
      .set('Authorization', admin)
      .send({ status: 'REJECTED' })
      .expect(400);
    await request(http())
      .patch(`/api/renovacoes/${renewalId}`)
      .set('Authorization', admin)
      .send({ status: 'APPROVED' })
      .expect(200);
    await request(http())
      .patch(`/api/renovacoes/${renewalId}`)
      .set('Authorization', admin)
      .send({ status: 'APPROVED' })
      .expect(409);

    const after = await request(http()).get('/api/renovacoes/me').set('Authorization', parent).expect(200);
    expect(after.body.renovacoes.find((item: { id: string }) => item.id === renewalId).status).toBe('APPROVED');
    expect(after.body.catequizandos.find((item: { id: string }) => item.id === childId).documentosFaltantes).toEqual(
      [],
    );
  });

  it('permite reenviar a rematrícula recusada e preserva o histórico da decisão', async () => {
    const responsavel = await prisma.responsavel.findFirstOrThrow({ where: { usuario: { email: parentEmail } } });
    const second = await prisma.catequizando.create({
      data: { nome: 'Segundo E2E', dataNascimento: new Date('2016-01-01'), responsavelId: responsavel.id },
    });
    secondChildId = second.id.toString();

    const first = await renewalRequest(tokens.parent, secondChildId, true).expect(201);
    await request(http())
      .patch(`/api/renovacoes/${first.body.id}`)
      .set('Authorization', bearer(tokens.coordenador))
      .send({ status: 'REJECTED', observacoes: 'Comprovante ilegível' })
      .expect(200);

    const mine = await request(http())
      .get('/api/renovacoes/me')
      .set('Authorization', bearer(tokens.parent))
      .expect(200);
    const renewal = mine.body.renovacoes.find((item: { id: string }) => item.id === first.body.id);
    expect(renewal.status).toBe('REJECTED');
    expect(renewal.mensagens).toEqual(
      expect.arrayContaining([expect.objectContaining({ tipo: 'DECISAO', texto: 'Comprovante ilegível' })]),
    );

    const retry = await renewalRequest(tokens.parent, secondChildId, true).expect(201);
    expect(retry.body).toMatchObject({ id: first.body.id, status: 'PENDING' });
    expect(await prisma.renovacao.count({ where: { catequizandoId: second.id } })).toBe(1);
  });
});
