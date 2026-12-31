import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { MailerService } from '../src/common/mailer/mailer.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { S3StorageService } from '../src/common/storage/s3-storage.service';
import { traduzirErroVinculo } from '../src/modules/vinculos-turma/vinculo-turma.errors';
import { assertBancoE2E, assertConectadoAoBancoE2E } from './support/banco-e2e';

// Integração de perfis, turmas, encontros e frequência contra o banco DESCARTÁVEL de e2e (separado da homologação manual).
// Só roda com TEST_DATABASE_URL apontando exatamente para localhost:55433/catequese_e2e_temp.
// Limpeza: o histórico de vínculos (catequizando_turma_vinculo) é imutável e protege catequizandos, turmas e usuários
// que ele referencia; esses registros, identificados pelo sufixo único da execução, permanecem no banco de e2e.
// Para zerar o ambiente, recrie o banco catequese_e2e_temp (DROP/CREATE DATABASE + prisma migrate deploy), nunca com DELETE.
const databaseUrl = process.env.TEST_DATABASE_URL;
// TEST_DATABASE_URL é obrigatória: sem ela a suíte FALHA (não é ignorada) e nenhum banco é tocado.

const JWT_SECRET = 'test-secret-for-isolated-e2e';

describe('Perfis, turmas, encontros e frequência (banco de e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = 'Senha-E2E-Segura-1!';
  const email = (name: string) => `${name}-${suffix}@example.invalid`;
  const http = () => app.getHttpServer();
  const bearer = (token: string) => `Bearer ${token}`;
  const hoje = () => new Date();

  type Conta = { perfis: string[]; responsavel?: boolean; catequista?: boolean };
  const contas: Record<string, Conta> = {
    admin: { perfis: ['ADMINISTRADOR'] },
    coord: { perfis: ['COORDENADOR'] },
    cat: { perfis: ['CATEQUISTA'], catequista: true },
    cat2: { perfis: ['CATEQUISTA'], catequista: true },
    respA: { perfis: ['RESPONSAVEL'], responsavel: true },
    respB: { perfis: ['RESPONSAVEL'], responsavel: true },
    multi: { perfis: ['RESPONSAVEL', 'CATEQUISTA'], responsavel: true, catequista: true },
    coordResp: { perfis: ['COORDENADOR', 'RESPONSAVEL'], responsavel: true },
  };
  const tokens: Record<string, string> = {};
  const usuarioId: Record<string, bigint> = {};
  const responsavelId: Record<string, bigint> = {};
  const catequistaId: Record<string, bigint> = {};
  const emails = Object.keys(contas).map(email);

  let etapa1: bigint, etapa2: bigint;
  let turma1: bigint, turma1b: bigint, turma2: bigint, turmaInativa: bigint;
  let c1: bigint, c2: bigint, c3: bigint, c4: bigint;
  let conteudo: bigint, conteudoNaoLiberado: bigint;
  let encontroAntigo: bigint, encontroNovo: bigint;
  const idsCriados = { encontros: [] as bigint[], eventos: [] as bigint[] };

  const login = async (key: string) => {
    const response = await request(http())
      .post('/api/auth/login')
      .send({ email: email(key), senha: password });
    expect([200, 201]).toContain(response.status);
    return response.body.accessToken as string;
  };
  const get = (key: string, url: string) => request(http()).get(url).set('Authorization', bearer(tokens[key]));
  const put = (key: string, url: string, body: object) =>
    request(http()).put(url).set('Authorization', bearer(tokens[key])).send(body);
  const post = (key: string, url: string, body: object) =>
    request(http()).post(url).set('Authorization', bearer(tokens[key])).send(body);
  const patch = (key: string, url: string, body: object) =>
    request(http()).patch(url).set('Authorization', bearer(tokens[key])).send(body);
  const del = (key: string, url: string, body: object) =>
    request(http()).delete(url).set('Authorization', bearer(tokens[key])).send(body);

  beforeAll(async () => {
    assertBancoE2E(databaseUrl);
    process.env.DATABASE_URL = databaseUrl; // só a URL validada; o valor anterior de DATABASE_URL nunca é usado
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-isolated-e2e';
    delete process.env.DISABLE_AUTH;

    const module = await Test.createTestingModule({ imports: [AppModule] })
      // O Prisma recebe explicitamente a URL validada, sem depender do ambiente nem de .env.
      .overrideProvider(PrismaService)
      .useFactory({ factory: () => new PrismaService({ datasourceUrl: databaseUrl }) })
      .overrideProvider(S3StorageService)
      .useValue({})
      .overrideProvider(MailerService)
      .useValue({ sendMail: async () => ({ skipped: false }) })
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

    const hash = await bcrypt.hash(password, 4);
    for (const nome of ['ADMINISTRADOR', 'COORDENADOR', 'CATEQUISTA', 'RESPONSAVEL']) {
      await prisma.perfil.upsert({ where: { nome }, create: { nome }, update: {} });
    }
    const perfilId = async (nome: string) => (await prisma.perfil.findUniqueOrThrow({ where: { nome } })).id;

    let cpf = 10;
    for (const [key, conta] of Object.entries(contas)) {
      const usuario = await prisma.usuario.create({
        data: {
          nome: `E2E ${key}`,
          email: email(key),
          senha: hash,
          ativo: true,
          primeiroAcesso: false,
          perfis: { create: await Promise.all(conta.perfis.map(async (p) => ({ perfilId: await perfilId(p) }))) },
          ...(conta.responsavel && { responsavel: { create: { cpf: `0000000${cpf++}`, parentesco: 'Mãe' } } }),
          ...(conta.catequista && { catequista: { create: {} } }),
        },
        include: { responsavel: true, catequista: true },
      });
      usuarioId[key] = usuario.id;
      if (usuario.responsavel) responsavelId[key] = usuario.responsavel.id;
      if (usuario.catequista) catequistaId[key] = usuario.catequista.id;
    }

    etapa1 = (await prisma.etapaCatequetica.create({ data: { nome: `Etapa A ${suffix}`, ordem: 9001, ativa: true } }))
      .id;
    etapa2 = (await prisma.etapaCatequetica.create({ data: { nome: `Etapa B ${suffix}`, ordem: 9002, ativa: true } }))
      .id;
    const ano = hoje().getFullYear();
    const novaTurma = async (nome: string, etapaId: bigint, ativa = true) =>
      (await prisma.turma.create({ data: { nome: `${nome} ${suffix}`, etapaId, ano, ativa } })).id;
    turma1 = await novaTurma('T1', etapa1);
    turma1b = await novaTurma('T1b', etapa1);
    turma2 = await novaTurma('T2', etapa2);
    turmaInativa = await novaTurma('Tinativa', etapa1, false);

    await prisma.turmaCatequista.createMany({
      data: [
        { turmaId: turma1, catequistaId: catequistaId.cat },
        { turmaId: turma2, catequistaId: catequistaId.cat2 },
        { turmaId: turma1b, catequistaId: catequistaId.multi },
      ],
    });

    // O cadastro com turma passa pelo endpoint real: o catequizando e o vínculo histórico nascem na mesma transação
    // (escrever turmaId direto no banco é recusado pelos triggers do histórico).
    tokens.coord = await login('coord');
    const filho = async (nome: string, dono: string, turmaId: bigint | null) => {
      const resposta = await request(http())
        .post('/api/catequizandos')
        .set('Authorization', bearer(tokens.coord))
        .send({
          nome: `${nome} ${suffix}`,
          dataNascimento: '2016-01-01',
          responsavelId: responsavelId[dono].toString(),
          ...(turmaId !== null && { turmaId: turmaId.toString() }),
        })
        .expect(201);
      return BigInt(resposta.body.id);
    };
    c1 = await filho('Filho1', 'respA', turma1);
    c2 = await filho('Filho2', 'respB', turma1);
    c3 = await filho('Filho3', 'multi', turma1);
    c4 = await filho('Filho4', 'respA', null);

    conteudo = (await prisma.conteudoCatequetico.create({ data: { titulo: `Conteúdo liberado ${suffix}` } })).id;
    conteudoNaoLiberado = (
      await prisma.conteudoCatequetico.create({ data: { titulo: `Conteúdo não liberado ${suffix}` } })
    ).id;
    await prisma.disponibilizacaoConteudo.create({
      data: { conteudoId: conteudo, catequistaId: catequistaId.cat, usuarioLiberadorId: usuarioId.admin, ativo: true },
    });

    // Encontro histórico já com uma presença registrada (usado para provar que transferir/cancelar preserva o histórico).
    encontroAntigo = (
      await prisma.encontroCatequetico.create({
        data: { turmaId: turma1, conteudoId: conteudo, data: new Date('2026-01-10T10:00:00Z'), tema: 'Histórico' },
      })
    ).id;
    idsCriados.encontros.push(encontroAntigo);
    await prisma.frequencia.create({ data: { catequizandoId: c1, encontroId: encontroAntigo, status: 'PRESENTE' } });

    for (const key of Object.keys(contas)) tokens[key] = await login(key);
  });

  afterAll(async () => {
    try {
      if (prisma) {
        const turmas = [turma1, turma1b, turma2, turmaInativa].filter(Boolean);
        const encontros = await prisma.encontroCatequetico.findMany({
          where: { turmaId: { in: turmas } },
          select: { id: true },
        });
        const encontroIds = encontros.map((e) => e.id);
        await prisma.frequencia.deleteMany({ where: { encontroId: { in: encontroIds } } });
        await prisma.encontroCatequetico.deleteMany({ where: { id: { in: encontroIds } } });
        await prisma.evento.deleteMany({ where: { id: { in: idsCriados.eventos } } });
        // só com o id do admin criado aqui: um filtro indefinido apagaria registros que não são deste teste
        if (usuarioId.admin) {
          await prisma.disponibilizacaoConteudo.deleteMany({ where: { usuarioLiberadorId: usuarioId.admin } });
        }
        await prisma.conteudoCatequetico.deleteMany({
          where: { id: { in: [conteudo, conteudoNaoLiberado].filter(Boolean) } },
        });
        // O histórico de vínculos é imutável (sem DELETE, chaves NoAction): nada que ele referencia é apagado, e nenhum
        // trigger é desligado. Apaga-se somente o que este teste criou e que nenhum vínculo referencia; o restante
        // fica no banco de e2e, identificado pelo sufixo único da execução (veja a estratégia no cabeçalho).
        const cadastrados = [c1, c2, c3, c4].filter(Boolean);
        const vinculos = await prisma.catequizandoTurmaVinculo.findMany({
          where: { OR: [{ catequizandoId: { in: cadastrados } }, { turmaId: { in: turmas } }] },
          select: { catequizandoId: true, turmaId: true, usuarioInicioId: true, usuarioFimId: true },
        });
        const comHistorico = new Set(vinculos.map((v) => v.catequizandoId));
        const turmasComHistorico = new Set(vinculos.map((v) => v.turmaId));
        const autores = new Set(
          vinculos.flatMap((v) => [v.usuarioInicioId, v.usuarioFimId]).filter(Boolean) as bigint[],
        );

        await prisma.catequizando.deleteMany({
          where: { id: { in: cadastrados.filter((id) => !comHistorico.has(id)) } },
        });
        await prisma.turma.deleteMany({ where: { id: { in: turmas.filter((id) => !turmasComHistorico.has(id)) } } });
        for (const etapaId of [etapa1, etapa2].filter(Boolean)) {
          if ((await prisma.turma.count({ where: { etapaId } })) === 0) {
            await prisma.etapaCatequetica.deleteMany({ where: { id: etapaId } });
          }
        }
        // Usuários que ainda são referenciados: autores dos vínculos, responsáveis dos catequizandos mantidos e
        // catequistas das turmas mantidas.
        const mantidos = await prisma.usuario.findMany({
          where: {
            email: { in: emails },
            OR: [
              { id: { in: [...autores] } },
              { responsavel: { catequizandos: { some: {} } } },
              { catequista: { turmas: { some: {} } } },
            ],
          },
          select: { id: true },
        });
        await prisma.usuario.deleteMany({
          where: { email: { in: emails }, id: { notIn: mantidos.map((u) => u.id) } },
        });
      }
    } finally {
      if (app) await app.close();
    }
  });

  describe('múltiplos perfis', () => {
    it('catequista + responsável usa a área do catequista (antes: 403 por perfil indefinido) e a de responsável', async () => {
      await get('multi', '/api/frequencia/encontros').expect(200);
      const filhos = await get('multi', '/api/responsaveis/filhos/meus-filhos').expect(200);
      expect(filhos.body.map((f: { id: string }) => f.id)).toEqual([c3.toString()]);
    });

    it('o mesmo usuário não alcança rotas da coordenação nem altera turmas', async () => {
      await get('multi', `/api/frequencia/turma/${turma1}/estatisticas`).expect(403);
      await get('multi', `/api/frequencia/turma/${turma1}/registros`).expect(403);
      await put('multi', `/api/catequizandos/${c4}/turma`, { turmaId: turma1.toString() }).expect(403);
      const c4Depois = await prisma.catequizando.findUniqueOrThrow({ where: { id: c4 } });
      expect(c4Depois.turmaId).toBeNull();
    });

    it('token adulterado afirmando ADMINISTRADOR não eleva um responsável (perfis reais vêm do banco)', async () => {
      const forjado = new JwtService().sign(
        { sub: usuarioId.respA.toString(), email: email('respA'), perfis: ['ADMINISTRADOR'], tokenUse: 'access' },
        { secret: JWT_SECRET },
      );
      await request(http())
        .get(`/api/frequencia/turma/${turma1}/estatisticas`)
        .set('Authorization', bearer(forjado))
        .expect(403);
      await request(http())
        .put(`/api/catequizandos/${c4}/turma`)
        .set('Authorization', bearer(forjado))
        .send({ turmaId: turma1.toString() })
        .expect(403);
    });

    it('coordenador + responsável: coordena e também é responsável, cada rota no papel correto', async () => {
      await get('coordResp', `/api/frequencia/turma/${turma1}/estatisticas`).expect(200);
      await get('coordResp', '/api/responsaveis/filhos/meus-filhos').expect(200);
      await post('coordResp', '/api/frequencia/registrar', {
        encontroId: encontroAntigo.toString(),
        presencas: [{ catequizandoId: c1.toString(), status: 'PRESENTE' }],
      }).expect(403);
    });
  });

  describe('coordenador: atribuir e transferir catequizando', () => {
    it('lista catequizandos sem turma com a etapa de referência', async () => {
      const r = await get('coord', '/api/catequizandos?semTurma=true&limit=100').expect(200);
      const c = r.body.catequizandos.find((x: { id: string }) => x.id === c4.toString());
      expect(c).toBeDefined();
      expect(c.turma).toBeNull();
      expect(c.responsavel.nome).toBe('E2E respA');
    });

    it('somente coordenação e administração alteram a turma', async () => {
      for (const key of ['cat', 'respA', 'multi']) {
        await put(key, `/api/catequizandos/${c4}/turma`, { turmaId: turma1.toString() }).expect(403);
      }
      expect((await prisma.catequizando.findUniqueOrThrow({ where: { id: c4 } })).turmaId).toBeNull();
    });

    it('atribui, recusa turma de outra etapa e turma inativa, e transfere para turma compatível', async () => {
      await put('coord', `/api/catequizandos/${c4}/turma`, { turmaId: turma1.toString() }).expect(200);
      await put('coord', `/api/catequizandos/${c4}/turma`, { turmaId: turma2.toString() }).expect(400);
      await put('coord', `/api/catequizandos/${c4}/turma`, { turmaId: turmaInativa.toString() }).expect(400);
      await put('coord', `/api/catequizandos/${c4}/turma`, { turmaId: '999999999999' }).expect(404);
      await put('coord', '/api/catequizandos/abc/turma', { turmaId: turma1.toString() }).expect(400);
      await put('admin', `/api/catequizandos/${c4}/turma`, { turmaId: turma1b.toString() }).expect(200);
      expect((await prisma.catequizando.findUniqueOrThrow({ where: { id: c4 } })).turmaId).toBe(turma1b);
    });

    it('transferir não apaga nem altera a frequência histórica', async () => {
      const antes = await prisma.frequencia.findFirstOrThrow({
        where: { catequizandoId: c1, encontroId: encontroAntigo },
      });
      await put('coord', `/api/catequizandos/${c1}/turma`, { turmaId: turma1b.toString() }).expect(200);
      const durante = await prisma.frequencia.findFirstOrThrow({
        where: { catequizandoId: c1, encontroId: encontroAntigo },
      });
      expect(durante.id).toBe(antes.id);
      expect(durante.status).toBe('PRESENTE');
      await put('coord', `/api/catequizandos/${c1}/turma`, { turmaId: turma1.toString() }).expect(200);
    });
  });

  describe('encontros', () => {
    const corpo = (turmaId: bigint, conteudoId: bigint) => ({
      turmaId: turmaId.toString(),
      conteudoId: conteudoId.toString(),
      // Depois dos vínculos criados no beforeAll: a chamada espera quem estava na turma NA DATA do encontro.
      data: new Date(Date.now() + 3600 * 1000).toISOString(),
      tema: 'Encontro E2E',
    });

    it('só a coordenação cria encontro (catequista recebe 403); nada é pré-preenchido', async () => {
      await post('cat', '/api/encontros', corpo(turma1, conteudo)).expect(403);
      await post('cat2', '/api/encontros', corpo(turma1, conteudo)).expect(403);
      await post('respA', '/api/encontros', corpo(turma1, conteudo)).expect(403);
      await post('respA', '/api/encontros', { ...corpo(turma1, conteudo), turmaId: 'abc' }).expect(403);

      const r = await post('coord', '/api/encontros', corpo(turma1, conteudo)).expect(201);
      encontroNovo = BigInt(r.body.id);
      idsCriados.encontros.push(encontroNovo);
      expect(r.body.chamada.situacao).toBe('PENDENTE');
      expect(await prisma.frequencia.count({ where: { encontroId: encontroNovo } })).toBe(0);
    });

    it('coordenação consulta encontros; responsável só os da turma dos próprios filhos', async () => {
      const coord = await get('coord', `/api/encontros?turmaId=${turma1}`).expect(200);
      expect(coord.body.encontros.map((e: { id: string }) => e.id)).toContain(encontroNovo.toString());

      const resp = await get('respA', `/api/encontros?turmaId=${turma1}`).expect(200);
      expect(resp.body.encontros.length).toBeGreaterThan(0);
      await get('respA', `/api/encontros?turmaId=${turma2}`).expect(403);
      await get('respB', `/api/encontros/${encontroNovo}`).expect(200);
      await get('cat2', `/api/encontros/${encontroNovo}`).expect(403);
    });
  });

  describe('frequência', () => {
    it('chamada nasce pendente e vira parcial e depois concluída; faltas só quando registradas', async () => {
      const antes = await get('cat', `/api/frequencia/encontros?turmaId=${turma1}`).expect(200);
      const novo = antes.body.encontros.find((e: { id: string }) => e.id === encontroNovo.toString());
      expect(novo.chamada.situacao).toBe('PENDENTE');
      expect(novo.catequizandos.every((c: { presenca: unknown }) => c.presenca === null)).toBe(true);

      const parcial = await post('cat', '/api/frequencia/registrar', {
        encontroId: encontroNovo.toString(),
        presencas: [{ catequizandoId: c1.toString(), status: 'PRESENTE' }],
      }).expect(201);
      expect(parcial.body.chamada.situacao).toBe('PARCIAL');

      const concluida = await post('cat', '/api/frequencia/registrar', {
        encontroId: encontroNovo.toString(),
        presencas: [
          { catequizandoId: c1.toString(), status: 'PRESENTE' },
          { catequizandoId: c2.toString(), status: 'AUSENTE' },
          { catequizandoId: c3.toString(), status: 'JUSTIFICADO', motivo: 'Doença' },
        ],
      }).expect(201);
      expect(concluida.body.chamada.situacao).toBe('CONCLUIDA');
      // registrar de novo não duplica (índice único + upsert)
      expect(await prisma.frequencia.count({ where: { encontroId: encontroNovo } })).toBe(3);
    });

    it('recusa lista vazia, duplicados, catequizando de outra turma, catequista sem vínculo e perfis indevidos', async () => {
      const base = { encontroId: encontroNovo.toString() };
      await post('cat', '/api/frequencia/registrar', { ...base, presencas: [] }).expect(400);
      await post('cat', '/api/frequencia/registrar', {
        ...base,
        presencas: [
          { catequizandoId: c1.toString(), status: 'PRESENTE' },
          { catequizandoId: c1.toString(), status: 'AUSENTE' },
        ],
      }).expect(400);
      await post('cat', '/api/frequencia/registrar', {
        ...base,
        presencas: [{ catequizandoId: c4.toString(), status: 'PRESENTE' }],
      }).expect(400);
      await post('cat', '/api/frequencia/registrar', {
        ...base,
        presencas: [{ catequizandoId: 'x', status: 'PRESENTE' }],
      }).expect(400);
      for (const key of ['cat2', 'coord', 'admin', 'respA']) {
        await post(key, '/api/frequencia/registrar', {
          ...base,
          presencas: [{ catequizandoId: c1.toString(), status: 'PRESENTE' }],
        }).expect(403);
      }
    });

    it('simultâneas: duas chamadas ao mesmo tempo terminam sem duplicar nem 500', async () => {
      const envio = (status: string) =>
        post('cat', '/api/frequencia/registrar', {
          encontroId: encontroNovo.toString(),
          presencas: [{ catequizandoId: c1.toString(), status }],
        });
      const [a, b] = await Promise.all([envio('PRESENTE'), envio('AUSENTE')]);
      for (const r of [a, b]) expect([201, 409]).toContain(r.status);
      expect(await prisma.frequencia.count({ where: { encontroId: encontroNovo, catequizandoId: c1 } })).toBe(1);
      await envio('PRESENTE').expect(201);
    });

    it('coordenação analisa a turma: registros, estatísticas e correção individual', async () => {
      const registros = await get('coord', `/api/frequencia/turma/${turma1}/registros`).expect(200);
      expect(registros.body.total).toBe(4);
      expect(registros.body.frequencias[0]).toHaveProperty('catequizandoNome');

      const stats = await get('coord', `/api/frequencia/turma/${turma1}/estatisticas`).expect(200);
      expect(stats.body).toMatchObject({
        totalEncontros: 2,
        totalRegistros: 4,
        presentes: 2,
        ausentes: 1,
        justificados: 1,
        percentualPresenca: 50,
        // O encontro antigo (2026-01-10) é anterior aos vínculos: ninguém era esperado na data e o registro de c1 fica
        // fora do vínculo. Ele não é chamada a fazer, mas aparece em NECESSITA_REVISAO (nada é escondido).
        chamadas: { pendentes: 0, parciais: 0, concluidas: 1 },
        confiabilidade: { confirmadas: 1, legadas: 0, necessitamRevisao: 1 },
      });

      const registroC2 = await prisma.frequencia.findFirstOrThrow({
        where: { catequizandoId: c2, encontroId: encontroNovo },
      });
      await patch('coord', `/api/frequencia/${registroC2.id}`, { status: 'PRESENTE' }).expect(200);
      const corrigido = await prisma.frequencia.findUniqueOrThrow({ where: { id: registroC2.id } });
      expect(corrigido.status).toBe('PRESENTE');
      expect(corrigido.dataRegistro).not.toBeNull();
      await patch('respA', `/api/frequencia/${registroC2.id}`, { status: 'AUSENTE' }).expect(403);

      await get('cat', `/api/frequencia/turma/${turma1}/estatisticas`).expect(403);
      await get('respA', `/api/frequencia/turma/${turma1}/registros`).expect(403);
    });
  });

  describe('responsável: filhos, turma, frequência e cronograma, sem acesso a outras famílias', () => {
    it('lista apenas os próprios filhos', async () => {
      const r = await get('respA', '/api/responsaveis/filhos/meus-filhos').expect(200);
      expect(r.body.map((f: { id: string }) => f.id).sort()).toEqual([c1.toString(), c4.toString()].sort());
      await get('cat', '/api/responsaveis/filhos/meus-filhos').expect(403);
    });

    it('consulta turma e frequência do próprio filho', async () => {
      const turma = await get('respA', `/api/responsaveis/filhos/${c1}/turma`).expect(200);
      expect(turma.body.turma.id).toBe(turma1.toString());
      const freq = await get('respA', `/api/frequencia/catequizando/${c1}`).expect(200);
      expect(freq.body.catequizando.id).toBe(c1.toString());
      expect(freq.body.frequencias.length).toBeGreaterThan(0);
      await get('respA', `/api/catequizandos/${c1}`).expect(200);
    });

    it('não acessa dados de filhos de outras famílias', async () => {
      await get('respA', `/api/responsaveis/filhos/${c2}/turma`).expect(403);
      await get('respA', `/api/frequencia/catequizando/${c2}`).expect(403);
      await get('respB', `/api/frequencia/catequizando/${c1}`).expect(403);
      await get('respA', `/api/catequizandos/${c2}`).expect(403);
      await get('respA', `/api/responsaveis/${responsavelId.respB}`).expect(403);
      await get('cat', `/api/frequencia/catequizando/${c1}`).expect(403);

      const lista = await get('respA', '/api/catequizandos?limit=100').expect(200);
      const ids = lista.body.catequizandos.map((c: { id: string }) => c.id);
      expect(ids).toEqual(expect.arrayContaining([c1.toString(), c4.toString()]));
      expect(ids).not.toContain(c2.toString());
      expect(ids).not.toContain(c3.toString());

      // tentar forçar outro responsável pela query não amplia o acesso
      const forcada = await get('respA', `/api/catequizandos?responsavelId=${responsavelId.respB}&limit=100`).expect(
        200,
      );
      expect(forcada.body.catequizandos.map((c: { id: string }) => c.id)).not.toContain(c2.toString());
    });

    it('cronograma mostra eventos gerais e das turmas dos próprios filhos, não de outras', async () => {
      const dataEvento = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const daTurma1 = await prisma.evento.create({
        data: { turmaId: turma1, titulo: `Evento T1 ${suffix}`, dataEvento },
      });
      const daTurma2 = await prisma.evento.create({
        data: { turmaId: turma2, titulo: `Evento T2 ${suffix}`, dataEvento },
      });
      idsCriados.eventos.push(daTurma1.id, daTurma2.id);

      const r = await get('respA', '/api/cronograma/eventos').expect(200);
      const titulos = r.body.eventos.map((e: { titulo: string }) => e.titulo);
      expect(titulos).toContain(`Evento T1 ${suffix}`);
      expect(titulos).not.toContain(`Evento T2 ${suffix}`);
    });
  });

  describe('histórico: cancelar encontro não apaga frequência', () => {
    it('preserva os registros, marca como cancelado e fora das estatísticas; chamada em cancelado é recusada', async () => {
      const antes = await prisma.frequencia.count({ where: { encontroId: encontroNovo } });
      expect(antes).toBe(3);

      await del('cat', `/api/encontros/${encontroNovo}`, { motivo: 'x' }).expect(403);
      await del('coord', `/api/encontros/${encontroNovo}`, { motivo: 'Chuva forte' }).expect(200);
      await del('coord', `/api/encontros/${encontroNovo}`, { motivo: 'Chuva forte' }).expect(200);

      expect(await prisma.frequencia.count({ where: { encontroId: encontroNovo } })).toBe(antes);
      const encontro = await prisma.encontroCatequetico.findUniqueOrThrow({ where: { id: encontroNovo } });
      expect(encontro.observacoes?.startsWith('[CANCELADO]')).toBe(true);
      expect(encontro.observacoes?.match(/\[CANCELADO\]/g)).toHaveLength(1);

      await post('cat', '/api/frequencia/registrar', {
        encontroId: encontroNovo.toString(),
        presencas: [{ catequizandoId: c1.toString(), status: 'PRESENTE' }],
      }).expect(400);

      const stats = await get('coord', `/api/frequencia/turma/${turma1}/estatisticas`).expect(200);
      expect(stats.body.encontrosCancelados).toBe(1);
      expect(stats.body.totalEncontros).toBe(1);
    });
  });

  describe('histórico de vínculos entre catequizando e turma', () => {
    const vinculosDe = (id: bigint) =>
      prisma.catequizandoTurmaVinculo.findMany({ where: { catequizandoId: id }, orderBy: { id: 'asc' } });

    it.each([
      ['c1', () => c1],
      ['c2', () => c2],
      ['c3', () => c3],
      ['c4', () => c4],
    ])('%s: turma atual igual ao único vínculo aberto', async (_nome, obter) => {
      const id = obter();
      const vinculos = await vinculosDe(id);
      const abertos = vinculos.filter((v) => v.fimEm === null);
      const atual = (await prisma.catequizando.findUniqueOrThrow({ where: { id } })).turmaId;
      expect(abertos).toHaveLength(1);
      expect(abertos[0].turmaId).toBe(atual);
      // períodos encadeados no mesmo instante: o fim de um é o início do seguinte
      vinculos.slice(0, -1).forEach((v, i) => expect(v.fimEm?.getTime()).toBe(vinculos[i + 1].inicioEm?.getTime()));
    });

    it('cadastro com turma pelo endpoint registra a atribuição inicial com o usuário responsável', async () => {
      const [primeiro] = await vinculosDe(c2);
      expect(primeiro).toMatchObject({ turmaId: turma1, origem: 'ATRIBUICAO', usuarioInicioId: usuarioId.coord });
      expect(primeiro.inicioEm).not.toBeNull();
      expect(await vinculosDe(c4)).not.toHaveLength(0); // c4 nasceu sem turma e ganhou histórico nas atribuições
    });

    it('atribuição e remanejamentos de c4 e c1 ficaram registrados com origem e encerramento', async () => {
      const v4 = await vinculosDe(c4);
      expect(v4.map((v) => v.origem)).toEqual(['ATRIBUICAO', 'REMANEJAMENTO']);
      expect(v4[0]).toMatchObject({ encerramento: 'REMANEJAMENTO', usuarioFimId: usuarioId.admin });
      const v1 = await vinculosDe(c1);
      expect(v1.map((v) => v.turmaId)).toEqual([turma1, turma1b, turma1]);
      expect(v1.slice(0, 2).every((v) => v.encerramento === 'REMANEJAMENTO')).toBe(true);
    });

    it('a frequência histórica de c1 continua ligada ao encontro da turma de origem', async () => {
      const f = await prisma.frequencia.findFirstOrThrow({ where: { catequizandoId: c1, encontroId: encontroAntigo } });
      expect(f.status).toBe('PRESENTE');
    });

    it('catequizando com histórico não pode ser excluído (409) e nada é apagado', async () => {
      const antes = await prisma.catequizandoTurmaVinculo.count({
        where: { catequizandoId: { in: [c1, c2, c3, c4] } },
      });
      await del('admin', `/api/catequizandos/${c1}`, {}).expect(409);
      expect(await prisma.catequizando.count({ where: { id: c1 } })).toBe(1);
      expect(await prisma.catequizandoTurmaVinculo.count({ where: { catequizandoId: { in: [c1, c2, c3, c4] } } })).toBe(
        antes,
      );
    });

    it('escrever turmaId sem histórico é recusado pelo banco (CT001) e vira 409; nada muda', async () => {
      const atual = (await prisma.catequizando.findUniqueOrThrow({ where: { id: c2 } })).turmaId;
      const outra = atual === turma1 ? turma1b : turma1;
      let erro: unknown;
      try {
        await prisma.catequizando.update({ where: { id: c2 }, data: { turmaId: outra } });
      } catch (e) {
        erro = e;
      }
      expect(erro).toBeDefined();
      expect(traduzirErroVinculo(erro)?.getStatus()).toBe(409);
      expect((await prisma.catequizando.findUniqueOrThrow({ where: { id: c2 } })).turmaId).toBe(atual);
    });

    it('o histórico é imutável: UPDATE de vínculo encerrado e DELETE são recusados', async () => {
      const [encerrado] = (await vinculosDe(c1)).filter((v) => v.fimEm !== null);
      await expect(
        prisma.catequizandoTurmaVinculo.update({ where: { id: encerrado.id }, data: { motivo: 'adulterado' } }),
      ).rejects.toThrow(/VINCULO_TURMA_INCONSISTENTE/);
      await expect(prisma.catequizandoTurmaVinculo.delete({ where: { id: encerrado.id } })).rejects.toThrow(
        /VINCULO_TURMA_INCONSISTENTE/,
      );
    });
  });
});
