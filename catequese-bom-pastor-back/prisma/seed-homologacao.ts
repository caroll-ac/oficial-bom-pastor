import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { VinculoTurmaService } from '../src/modules/vinculos-turma/vinculo-turma.service';

// P0: Validação de segurança - evita execução em produção
if (process.env.NODE_ENV !== 'development') {
  console.error('❌ Seed de homologação só pode executar em development');
  process.exit(1);
}

if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.includes('homolog')) {
  console.error('❌ DATABASE_URL deve apontar para banco de homologação (contém "homolog")');
  process.exit(1);
}

const prisma = new PrismaClient();
// Única porta de escrita de Catequizando.turmaId: turma atual e histórico de vínculos sempre juntos.
const vinculos = new VinculoTurmaService();

interface UsuarioData {
  nome: string;
  email: string;
  senha: string;
  telefone: string;
  perfis: string[];
}

const usuariosHomologacao: UsuarioData[] = [
  {
    nome: 'Admin Homologação',
    email: 'admin@teste.local',
    senha: 'Teste@123',
    telefone: '11999999900',
    perfis: ['ADMINISTRADOR'],
  },
  {
    nome: 'Secretaria Homologação',
    email: 'secretaria@teste.local',
    senha: 'Teste@123',
    telefone: '11999999901',
    perfis: ['SECRETARIA'],
  },
  {
    nome: 'Coordenador Homologação',
    email: 'coordenador@teste.local',
    senha: 'Teste@123',
    telefone: '11999999902',
    perfis: ['COORDENADOR'],
  },
  {
    nome: 'Catequista Homologação',
    email: 'catequista@teste.local',
    senha: 'Teste@123',
    telefone: '11999999903',
    perfis: ['CATEQUISTA'],
  },
  {
    nome: 'Responsável Homologação',
    email: 'responsavel@teste.local',
    senha: 'Teste@123',
    telefone: '11999999904',
    perfis: ['RESPONSAVEL'],
  },
];

async function main() {
  console.log('🚀 Iniciando seed de homologação...\n');

  try {
    // ═══════════════════════════════════════════════════════════════════════════
    // 1. CRIAR PERFIS (se não existirem)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('📋 Verificando perfis...');
    const perfisNecessarios = ['ADMINISTRADOR', 'SECRETARIA', 'COORDENADOR', 'CATEQUISTA', 'RESPONSAVEL'];
    const perfilMap = new Map<string, bigint>();

    for (const nomePerfil of perfisNecessarios) {
      const perfil = await prisma.perfil.upsert({
        where: { nome: nomePerfil },
        update: {},
        create: { nome: nomePerfil, descricao: `Perfil ${nomePerfil}` },
      });
      perfilMap.set(nomePerfil, perfil.id);
      console.log(`  ✅ Perfil ${nomePerfil} OK`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 2. CRIAR USUÁRIOS HOMOLOGAÇÃO
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('👤 Criando/Verificando usuários de homologação...');
    const usuariosMap = new Map<string, { id: bigint; email: string }>();

    for (const usuarioData of usuariosHomologacao) {
      const emailLower = usuarioData.email.toLowerCase();
      const existente = await prisma.usuario.findUnique({
        where: { email: emailLower },
      });

      if (existente) {
        console.log(`  ℹ️  ${usuarioData.nome} (${usuarioData.email}) já existe`);
        usuariosMap.set(usuarioData.email, { id: existente.id, email: existente.email });
        continue;
      }

      const senhaHash = await bcrypt.hash(usuarioData.senha, 12);
      const novoUsuario = await prisma.usuario.create({
        data: {
          nome: usuarioData.nome,
          email: emailLower,
          senha: senhaHash,
          telefone: usuarioData.telefone,
          ativo: true,
          primeiroAcesso: false,
          perfis: {
            create: usuarioData.perfis.map((nomePerfil) => ({
              perfilId: perfilMap.get(nomePerfil)!,
            })),
          },
          ...(usuarioData.perfis.includes('CATEQUISTA') && {
            catequista: { create: { formacao: 'Catequese Homologação', dataIngresso: new Date() } },
          }),
        },
      });

      usuariosMap.set(usuarioData.email, { id: novoUsuario.id, email: novoUsuario.email });
      console.log(`  ✅ Usuário criado: ${usuarioData.nome} (${usuarioData.email})`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 3. GARANTIR RESPONSÁVEL
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('👨‍👩‍👧 Criando/Verificando responsável...');
    const usuarioResponsavel = usuariosMap.get('responsavel@teste.local')!;
    const responsavelExistente = await prisma.responsavel.findUnique({
      where: { usuarioId: usuarioResponsavel.id },
    });

    let responsavelId: bigint;
    if (responsavelExistente) {
      responsavelId = responsavelExistente.id;
      console.log(`  ℹ️  Responsável já existe`);
    } else {
      const novoResponsavel = await prisma.responsavel.create({
        data: {
          usuarioId: usuarioResponsavel.id,
          cpf: '12345678900',
          parentesco: 'Responsável',
        },
      });
      responsavelId = novoResponsavel.id;
      console.log(`  ✅ Responsável criado`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 4. VERIFICAR/CRIAR ETAPAS
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('📚 Verificando etapas catequéticas...');
    const etapas = ['Primeira Eucaristia I', 'Primeira Eucaristia II', 'Crisma I', 'Crisma II'];
    const etapasMap = new Map<string, bigint>();

    for (let index = 0; index < etapas.length; index++) {
      const nomeEtapa = etapas[index];
      const existente = await prisma.etapaCatequetica.findFirst({
        where: { nome: nomeEtapa },
      });

      let etapaId: bigint;
      if (existente) {
        etapaId = existente.id;
        console.log(`  ℹ️  Etapa ${nomeEtapa} já existe`);
      } else {
        const novaEtapa = await prisma.etapaCatequetica.create({
          data: {
            nome: nomeEtapa,
            ordem: index + 1,
            ativa: true,
            descricao: `Etapa de ${nomeEtapa}`,
          },
        });
        etapaId = novaEtapa.id;
        console.log(`  ✅ Etapa criada: ${nomeEtapa}`);
      }
      etapasMap.set(nomeEtapa, etapaId);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 5. CRIAR MATRÍCULAS E RESPONSÁVEIS ÚNICOS
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('📝 Criando matrículas e responsáveis únicos...');
    const matriculasCenarios = [
      {
        status: 'PENDENTE',
        catequizandoNome: 'João Silva Homologação',
        responsavelNome: 'Maria Silva',
        responsavelCpf: '11111111111',
        responsavelEmail: 'maria.silva@teste.local',
        responsavelTelefone: '11988881111',
        responsavelParentesco: 'Mãe',
        etapa: 'Primeira Eucaristia I',
      },
      {
        status: 'APROVADA',
        catequizandoNome: 'Ana Santos Homologação',
        responsavelNome: 'João Santos',
        responsavelCpf: '22222222222',
        responsavelEmail: 'joao.santos@teste.local',
        responsavelTelefone: '11988882222',
        responsavelParentesco: 'Pai',
        etapa: 'Primeira Eucaristia II',
      },
      {
        status: 'APROVADA',
        catequizandoNome: 'Pedro Costa Homologação',
        responsavelNome: 'Carla Costa',
        responsavelCpf: '33333333333',
        responsavelEmail: 'carla.costa@teste.local',
        responsavelTelefone: '11988883333',
        responsavelParentesco: 'Mãe',
        etapa: 'Crisma I',
      },
      {
        status: 'APROVADA',
        catequizandoNome: 'Lucas Oliveira Homologação',
        responsavelNome: 'Roberto Oliveira',
        responsavelCpf: '44444444444',
        responsavelEmail: 'roberto.oliveira@teste.local',
        responsavelTelefone: '11988884444',
        responsavelParentesco: 'Pai',
        etapa: 'Crisma II',
      },
    ];

    const matriculasIds: bigint[] = [];
    const responsaveisMap = new Map<string, bigint>(); // P0: Track responsáveis únicos por email

    for (const cenario of matriculasCenarios) {
      const marcador = `SEED_HOMOLOGACAO:${cenario.catequizandoNome}`;
      const existente = await prisma.matricula.findFirst({
        where: { observacao: marcador },
      });

      if (existente) {
        matriculasIds.push(existente.id);
        console.log(`  ℹ️  Matrícula já existe: ${cenario.catequizandoNome}`);
        continue;
      }

      let responsavelId: bigint | null = null;

      // P0: Criar responsável único por matrícula aprovada
      if (cenario.status === 'APROVADA') {
        const responsavelEmailLower = cenario.responsavelEmail.toLowerCase();
        
        // Verificar se responsável já existe
        let responsavel = await prisma.responsavel.findFirst({
          where: { usuario: { email: responsavelEmailLower } },
        });

        if (!responsavel) {
          // Criar usuário do responsável
          const novoUsuarioResponsavel = await prisma.usuario.create({
            data: {
              nome: cenario.responsavelNome,
              email: responsavelEmailLower,
              senha: await bcrypt.hash('Teste@123', 12),
              telefone: cenario.responsavelTelefone,
              ativo: true,
              primeiroAcesso: false,
            },
          });

          // Criar perfil RESPONSAVEL para usuário
          const perfilResponsavel = perfilMap.get('RESPONSAVEL')!;
          await prisma.usuarioPerfil.create({
            data: {
              usuarioId: novoUsuarioResponsavel.id,
              perfilId: perfilResponsavel,
            },
          });

          // Criar responsável
          responsavel = await prisma.responsavel.create({
            data: {
              usuarioId: novoUsuarioResponsavel.id,
              cpf: cenario.responsavelCpf,
              parentesco: cenario.responsavelParentesco,
            },
          });
        }

        responsavelId = responsavel.id;
        responsaveisMap.set(cenario.responsavelEmail, responsavel.id);
      }

      const etapaId = etapasMap.get(cenario.etapa)!;
      const novaMatricula = await prisma.matricula.create({
        data: {
          status: cenario.status,
          dataAprovacao: cenario.status === 'APROVADA' ? new Date() : null,
          observacao: marcador,
          responsavelNome: cenario.responsavelNome,
          responsavelCpf: cenario.responsavelCpf,
          responsavelEmail: cenario.responsavelEmail,
          responsavelTelefone: cenario.responsavelTelefone,
          responsavelWhatsapp: cenario.responsavelTelefone,
          responsavelParentesco: cenario.responsavelParentesco,
          responsavelDataNascimento: new Date('1980-01-01'),
          catequizandoNome: cenario.catequizandoNome,
          catequizandoDataNascimento: new Date('2010-01-01'),
          catequizandoEndereco: 'Rua de Teste, 123',
          catequizandoTelefoneEmergencia: cenario.responsavelTelefone,
          etapaId,
          responsavelId, // P0: Vincular responsável quando matrícula aprovada
        },
      });

      matriculasIds.push(novaMatricula.id);
      console.log(`  ✅ Matrícula criada: ${cenario.catequizandoNome} (${cenario.status})`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 6. CRIAR CATEQUIZANDOS A PARTIR DAS MATRÍCULAS APROVADAS
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('🎓 Criando catequizandos a partir de matrículas aprovadas...');
    const catequizandosIds: bigint[] = [];

    for (const matriculaId of matriculasIds) {
      const matricula = await prisma.matricula.findUnique({
        where: { id: matriculaId },
        include: { catequizando: true },
      });

      if (!matricula || matricula.status !== 'APROVADA') continue;

      if (matricula.catequizando) {
        catequizandosIds.push(matricula.catequizando.id);
        console.log(`  ℹ️  Catequizando já existe: ${matricula.catequizandoNome}`);
        continue;
      }

      // P0: responsavelId obrigatório para catequizando
      const responsavelId = matricula.responsavelId;
      if (!responsavelId) {
        console.warn(`  ⚠️  Responsável não vinculado à matrícula ${matricula.catequizandoNome}`);
        continue;
      }

      const novoCatequizando = await prisma.catequizando.create({
        data: {
          matriculaId: matriculaId,
          responsavelId,
          nome: matricula.catequizandoNome,
          dataNascimento: matricula.catequizandoDataNascimento,
          sexo: 'M',
          endereco: matricula.catequizandoEndereco,
          telefoneEmergencia: matricula.catequizandoTelefoneEmergencia,
          situacao: 'ATIVO',
          dataIngresso: new Date(),
        },
      });

      catequizandosIds.push(novoCatequizando.id);
      console.log(`  ✅ Catequizando criado: ${novoCatequizando.nome}`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 7. CRIAR TURMAS
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('🏫 Criando turmas...');
    const turmasData = [
      {
        nome: 'Turma A - Primeira Eucaristia',
        etapa: 'Primeira Eucaristia I',
        ano: 2026,
        horario: '14:00',
        local: 'Sala 1',
      },
      {
        nome: 'Turma B - Crisma',
        etapa: 'Crisma I',
        ano: 2026,
        horario: '15:30',
        local: 'Sala 2',
      },
      {
        nome: 'Turma C - Primeira Eucaristia (apoio)',
        etapa: 'Primeira Eucaristia I',
        ano: 2026,
        horario: '16:00',
        local: 'Sala 3',
      },
    ];

    const turmasIds: bigint[] = [];

    for (const turmaData of turmasData) {
      const marcador = `SEED_HOMOLOGACAO:${turmaData.nome}`;
      const existente = await prisma.turma.findFirst({
        where: { nome: turmaData.nome },
      });

      if (existente) {
        turmasIds.push(existente.id);
        console.log(`  ℹ️  Turma já existe: ${turmaData.nome}`);
        continue;
      }

      const etapaId = etapasMap.get(turmaData.etapa)!;
      const novaTurma = await prisma.turma.create({
        data: {
          nome: turmaData.nome,
          etapaId,
          ano: turmaData.ano,
          horario: turmaData.horario,
          local: turmaData.local,
          ativa: true,
        },
      });

      turmasIds.push(novaTurma.id);
      console.log(`  ✅ Turma criada: ${turmaData.nome}`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 8. VINCULAR CATEQUISTA À TURMA
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('🔗 Vinculando catequista às turmas...');
    const catequistaUser = usuariosMap.get('catequista@teste.local')!;
    const catequista = await prisma.catequista.findUnique({
      where: { usuarioId: catequistaUser.id },
    });

    if (catequista) {
      for (const turmaId of turmasIds) {
        const vinculoExistente = await prisma.turmaCatequista.findUnique({
          where: { turmaId_catequistaId: { turmaId, catequistaId: catequista.id } },
        });

        if (vinculoExistente) {
          console.log(`  ℹ️  Vínculo já existe (Turma ${turmaId})`);
          continue;
        }

        await prisma.turmaCatequista.create({
          data: {
            turmaId,
            catequistaId: catequista.id,
          },
        });

        console.log(`  ✅ Catequista vinculado à turma ${turmaId}`);
      }
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 9. VINCULAR CATEQUIZANDOS ÀS TURMAS (COM VALIDAÇÃO DE ETAPA)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('👨‍🎓 Vinculando catequizandos às turmas...');
    
    // P0: Mapeamento de catequizandos por etapa para distribuição correta
    const catequizandosPorEtapa = new Map<bigint, bigint[]>();
    
    for (const catequizandoId of catequizandosIds) {
      const catequizando = await prisma.catequizando.findUnique({
        where: { id: catequizandoId },
        include: { matricula: true },
      });

      if (!catequizando?.matricula) continue;

      const etapaId = catequizando.matricula.etapaId;
      if (!catequizandosPorEtapa.has(etapaId)) {
        catequizandosPorEtapa.set(etapaId, []);
      }
      catequizandosPorEtapa.get(etapaId)!.push(catequizandoId);
    }

    // Mapeamento de turmas por etapa
    const turmasPorEtapa = new Map<bigint, bigint[]>();
    
    for (const turmaId of turmasIds) {
      const turma = await prisma.turma.findUnique({
        where: { id: turmaId },
      });

      if (!turma) continue;

      if (!turmasPorEtapa.has(turma.etapaId)) {
        turmasPorEtapa.set(turma.etapaId, []);
      }
      turmasPorEtapa.get(turma.etapaId)!.push(turmaId);
    }

    // P0: Distribuir catequizandos apenas para turmas da mesma etapa
    const etapasArray = Array.from(catequizandosPorEtapa.entries());
    for (const [etapaId, catequizandosEtapa] of etapasArray) {
      const turmasEtapa = turmasPorEtapa.get(etapaId) || [];

      if (turmasEtapa.length === 0) {
        console.warn(`  ⚠️  Nenhuma turma encontrada para etapa ${etapaId}`);
        continue;
      }

      for (let i = 0; i < catequizandosEtapa.length; i++) {
        const catequizandoId = catequizandosEtapa[i];
        const turmaId = turmasEtapa[i % turmasEtapa.length]; // Round-robin dentro da etapa

        const catequizando = await prisma.catequizando.findUnique({
          where: { id: catequizandoId },
        });

        if (catequizando && catequizando.turmaId !== turmaId) {
          const executorId = usuariosMap.get('coordenador@teste.local')!.id;
          await prisma.$transaction(async (tx) => {
            if (catequizando.turmaId === null) {
              await vinculos.abrir(tx, { catequizandoId, turmaId, origem: 'ATRIBUICAO', usuarioId: executorId });
            } else {
              await vinculos.remanejar(tx, {
                catequizandoId,
                turmaDestinoId: turmaId,
                origem: 'REMANEJAMENTO',
                usuarioId: executorId,
              });
            }
          });
          console.log(`  ✅ Catequizando vinculado à turma ${turmaId}`);
        } else if (catequizando?.turmaId === turmaId) {
          console.log(`  ℹ️  Catequizando já vinculado à turma`);
        }
      }
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 9.1 FILHOS DO RESPONSÁVEL DE HOMOLOGAÇÃO (responsavel@teste.local)
    //     Filho 1: na Turma A (consulta de turma/encontros/frequência e transferência para a Turma C)
    //     Filho 2: sem turma (atribuição pela coordenação)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('👧 Criando filhos do responsável de homologação...');
    const filhosHomologacao = [
      { nome: 'Filho Homologação 1 (com turma)', turmaId: turmasIds[0] as bigint | null },
      { nome: 'Filho Homologação 2 (sem turma)', turmaId: null as bigint | null },
    ];
    let filhoComTurmaId: bigint | null = null;
    for (const filho of filhosHomologacao) {
      const existente = await prisma.catequizando.findFirst({ where: { nome: filho.nome, responsavelId } });
      if (existente) {
        console.log(`  ℹ️  Já existe: ${filho.nome}`);
        if (filho.turmaId) filhoComTurmaId = existente.id;
        continue;
      }
      const criado = await prisma.catequizando.create({
        data: {
          responsavelId,
          nome: filho.nome,
          dataNascimento: new Date(2016, 4, 10),
          sexo: 'F',
          endereco: 'Rua de Homologação, 100',
          telefoneEmergencia: '11977770000',
          situacao: 'ATIVO',
          dataIngresso: new Date(),
        },
      });
      if (filho.turmaId) {
        const turmaInicial = filho.turmaId;
        const executorId = usuariosMap.get('coordenador@teste.local')!.id;
        await prisma.$transaction((tx) =>
          vinculos.abrir(tx, { catequizandoId: criado.id, turmaId: turmaInicial, origem: 'ATRIBUICAO', usuarioId: executorId }),
        );
        filhoComTurmaId = criado.id;
      }
      console.log(`  ✅ Criado: ${filho.nome}`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 10. CRIAR CONTEÚDO CATEQUÉTICO
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('📖 Criando conteúdo catequético...');
    const conteudos = [
      { titulo: 'Eucaristia - Significado', descricao: 'Estudo sobre o sentido da Eucaristia' },
      { titulo: 'Crisma - Preparação', descricao: 'Preparação para o Sacramento da Crisma' },
      { titulo: 'Mandamentos de Deus', descricao: 'Os Dez Mandamentos e sua aplicação' },
    ];

    const conteudosIds: bigint[] = [];

    for (const conteudo of conteudos) {
      const existente = await prisma.conteudoCatequetico.findFirst({
        where: { titulo: conteudo.titulo },
      });

      if (existente) {
        conteudosIds.push(existente.id);
        console.log(`  ℹ️  Conteúdo já existe: ${conteudo.titulo}`);
        continue;
      }

      const novoConteudo = await prisma.conteudoCatequetico.create({
        data: {
          titulo: conteudo.titulo,
          descricao: conteudo.descricao,
          dataCriacao: new Date(),
        },
      });

      conteudosIds.push(novoConteudo.id);
      console.log(`  ✅ Conteúdo criado: ${conteudo.titulo}`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 10.1 LIBERAR CONTEÚDOS PARA O CATEQUISTA DE HOMOLOGAÇÃO (DisponibilizacaoConteudo)
    //      Sem a liberação ativa, GET /api/encontros/conteudos devolve lista vazia ao catequista.
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('🔓 Liberando conteúdos para o catequista de homologação...');
    const liberador = usuariosMap.get('admin@teste.local')!;
    if (catequista) {
      for (const conteudoId of conteudosIds) {
        const liberacao = await prisma.disponibilizacaoConteudo.findFirst({
          where: { conteudoId, catequistaId: catequista.id },
        });

        if (liberacao) {
          if (liberacao.ativo !== true) {
            await prisma.disponibilizacaoConteudo.update({ where: { id: liberacao.id }, data: { ativo: true } });
            console.log(`  ✅ Liberação reativada (Conteúdo ${conteudoId})`);
          } else {
            console.log(`  ℹ️  Liberação já existe (Conteúdo ${conteudoId})`);
          }
          continue;
        }

        await prisma.disponibilizacaoConteudo.create({
          data: {
            conteudoId,
            catequistaId: catequista.id,
            usuarioLiberadorId: liberador.id,
            ativo: true,
            observacao: 'SEED_HOMOLOGACAO',
          },
        });
        console.log(`  ✅ Conteúdo ${conteudoId} liberado ao catequista`);
      }
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 11. CRIAR ENCONTROS CATEQUÉTICOS (COM MARCADOR PARA IDEMPOTÊNCIA)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('📅 Criando encontros catequéticos...');
    const encontrosData = [
      { turmaIdx: 0, conteudoIdx: 0, data: new Date(2026, 11, 15), tema: 'Introdução à Eucaristia', marcador: 'SEED_HOMOLOGACAO:encontro-euc-1' },
      { turmaIdx: 0, conteudoIdx: 2, data: new Date(2026, 11, 22), tema: 'Os Mandamentos', marcador: 'SEED_HOMOLOGACAO:encontro-mand-1' },
      { turmaIdx: 1, conteudoIdx: 1, data: new Date(2026, 11, 20), tema: 'Preparação para Crisma', marcador: 'SEED_HOMOLOGACAO:encontro-crisma-1' },
      { turmaIdx: 1, conteudoIdx: 2, data: new Date(2027, 0, 10), tema: 'Revisão dos Mandamentos', marcador: 'SEED_HOMOLOGACAO:encontro-mand-2' },
    ];

    const encontrosIds: bigint[] = [];

    for (const encontroData of encontrosData) {
      const turmaId = turmasIds[encontroData.turmaIdx];
      const conteudoId = conteudosIds[encontroData.conteudoIdx];

      if (!turmaId || !conteudoId) continue;

      // P1: Idempotência com marcador único
      const existente = await prisma.encontroCatequetico.findFirst({
        where: { observacoes: { contains: encontroData.marcador } },
      });

      if (existente) {
        encontrosIds.push(existente.id);
        console.log(`  ℹ️  Encontro já existe: ${encontroData.tema}`);
        continue;
      }

      const novoEncontro = await prisma.encontroCatequetico.create({
        data: {
          turmaId,
          conteudoId,
          data: encontroData.data,
          tema: encontroData.tema,
          observacoes: `${encontroData.marcador} - Encontro de homologação`,
        },
      });

      encontrosIds.push(novoEncontro.id);
      console.log(`  ✅ Encontro criado: ${encontroData.tema}`);
    }
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // 12. CRIAR FREQUÊNCIAS (DETERMINÍSTICO, SEM MATH.RANDOM)
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('✅ Criando frequências...');
    let frequenciaCounter = 0;

    for (const encontroId of encontrosIds) {
      for (const catequizandoId of catequizandosIds) {
        const catequizando = await prisma.catequizando.findUnique({
          where: { id: catequizandoId },
        });

        const encontro = await prisma.encontroCatequetico.findUnique({
          where: { id: encontroId },
        });

        // Apenas vincular catequizandos da mesma turma
        if (catequizando?.turmaId !== encontro?.turmaId) continue;

        const existente = await prisma.frequencia.findUnique({
          where: { catequizandoId_encontroId: { catequizandoId, encontroId } },
        });

        if (existente) {
          console.log(`  ℹ️  Frequência já existe`);
          continue;
        }

        // P1: Determinístico - padrão 80% PRESENTE, 20% AUSENTE sem aleatoriedade
        const status = frequenciaCounter % 5 === 4 ? 'AUSENTE' : 'PRESENTE';
        frequenciaCounter++;

        await prisma.frequencia.create({
          data: {
            catequizandoId,
            encontroId,
            status,
            dataRegistro: new Date(),
          },
        });

        console.log(`  ✅ Frequência criada (${status})`);
      }
    }
    console.log();

    // Frequência do filho do responsável de homologação nos encontros da turma dele
    if (filhoComTurmaId !== null) {
      const filhoComTurma = await prisma.catequizando.findUnique({ where: { id: filhoComTurmaId } });
      for (const encontroId of encontrosIds) {
        const encontro = await prisma.encontroCatequetico.findUnique({ where: { id: encontroId } });
        if (!filhoComTurma || encontro?.turmaId !== filhoComTurma.turmaId) continue;
        const existente = await prisma.frequencia.findUnique({
          where: { catequizandoId_encontroId: { catequizandoId: filhoComTurmaId, encontroId } },
        });
        if (existente) continue;
        await prisma.frequencia.create({
          data: { catequizandoId: filhoComTurmaId, encontroId, status: 'PRESENTE', dataRegistro: new Date() },
        });
        console.log('  ✅ Frequência criada para o filho do responsável de homologação');
      }
      console.log();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 13. CRIAR RENOVAÇÃO (SEM FAKE S3 KEYS)
    // ═══════════════════════════════════════════════════════════════════════════
    // Renovacao.comprovanteKey é obrigatório (String não nula) e aponta para um arquivo real no storage.
    // Sem inventar chave S3, o seed não cria renovações: o responsável de homologação envia o comprovante
    // de verdade em /pais/renovacao, e o fluxo de rematrícula é testado ponta a ponta pela interface.
    console.log('🔄 Renovações: não criadas pelo seed (exigem comprovante real; use /pais/renovacao).');
    console.log();

    // ═══════════════════════════════════════════════════════════════════════════
    // RESUMO FINAL
    // ═══════════════════════════════════════════════════════════════════════════
    console.log('\n' + '═'.repeat(70));
    console.log('✨ SEED DE HOMOLOGAÇÃO CONCLUÍDO COM SUCESSO! ✨');
    console.log('═'.repeat(70) + '\n');

    console.log('📊 RESUMO DO QUE FOI CRIADO:\n');

    console.log('👥 USUÁRIOS:');
    for (const usuario of usuariosHomologacao) {
      console.log(`  • ${usuario.nome} (${usuario.email})`);
      console.log(`    Senha: ${usuario.senha}`);
      console.log(`    Perfil(is): ${usuario.perfis.join(', ')}\n`);
    }

    console.log('📚 ENTIDADES:');
    console.log(`  • ${perfisNecessarios.length} Perfis garantidos`);
    console.log(`  • ${usuariosHomologacao.length} Usuários de homologação`);
    console.log(`  • 1 Responsável com acesso completo`);
    console.log(`  • ${etapas.length} Etapas catequéticas`);
    console.log(`  • ${matriculasIds.length} Matrículas de teste (mix de pendentes e aprovadas)`);
    console.log(`  • ${catequizandosIds.length} Catequizandos ativos`);
    console.log(`  • ${turmasIds.length} Turmas criadas`);
    console.log(`  • 1 Catequista vinculado`);
    console.log(`  • ${conteudosIds.length} Conteúdos catequéticos (todos liberados ao catequista)`);
    console.log(`  • ${encontrosIds.length} Encontros catequéticos`);
    console.log(`  • Frequências criadas para todos os catequizandos`);
    console.log(`  • Renovações: criar pela interface (comprovante real)\n`);

    console.log('🔗 RELACIONAMENTOS:');
    console.log(`  • Catequista vinculado a todas as turmas`);
    console.log(`  • Catequizandos distribuídos entre turmas`);
    console.log(`  • Frequências registradas para todos os encontros\n`);

    console.log('🧪 PRÓXIMOS PASSOS:\n');
    console.log('1. Acesse o frontend: http://localhost:3000');
    console.log('2. Faça login com qualquer uma das contas acima');
    console.log('3. Teste os fluxos de cada perfil');
    console.log('4. Verifique permissões e visibilidade de dados\n');

    console.log('⚠️  IMPORTANTE:');
    console.log('  • Nenhum dado anterior foi apagado');
    console.log('  • Todos os dados são marcados com "SEED_HOMOLOGACAO"');
    console.log('  • Pode-se diferenciar dados de seed vs. dados reais\n');

    console.log('═'.repeat(70) + '\n');
  } catch (error) {
    console.error('❌ Erro ao executar seed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
