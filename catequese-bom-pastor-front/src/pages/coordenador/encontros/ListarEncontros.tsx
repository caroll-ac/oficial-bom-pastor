import { fetchWithAuth } from '@/lib/api';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarDays, ClipboardCheck, Eye, Pencil, Plus, Search, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfiabilidadeBadge } from '@/components/frequencia/ConfiabilidadeChamada';
import { EmptyState, ErrorState, LoadingState, StatCard } from '@/components/layout/PageStates';
import { DashboardShell } from '@/components/layout/DashboardShell';
import {
  CancelarEncontroDialog,
  EncontroForm,
  RemarcarEncontroDialog,
  type AlvoCancelamento,
} from '@/components/encontros';
import { useEncontros, CriarEncontroInput, AtualizarEncontroInput, EncontroCatequetico } from '@/hooks/useEncontros';
import { useToast } from '@/hooks/use-toast';

type Aba = 'proximos' | 'realizados' | 'cancelados';
type FiltroChamada = '' | 'PENDENTE' | 'PARCIAL' | 'CONCLUIDA';

const ROTULO_CHAMADA: Record<string, string> = {
  PENDENTE: 'Chamada pendente',
  PARCIAL: 'Chamada parcial',
  CONCLUIDA: 'Chamada concluída',
};

const chaveMes = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const rotuloMes = (chave: string) => {
  const [ano, mes] = chave.split('-').map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit' });
const mesCurto = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dataCompleta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/**
 * Tela de encontros, compartilhada por perfil (a API continua sendo quem autoriza):
 * coordenação e administração criam, editam e cancelam; o catequista consulta, faz a chamada, remarca a data e anota observações.
 */
export function CoordenadorEncontrosPage() {
  const navigate = useNavigate();
  const ehCatequista = useLocation().pathname.startsWith('/catequista');
  const baseRota = ehCatequista ? '/catequista' : '/coordenador';
  const { loading, error, encontros, listarEncontros, criarEncontro, atualizarEncontro, cancelarEncontro } = useEncontros();
  const { toast } = useToast();

  const [turmas, setTurmas] = useState<Array<{ id: string; nome: string }>>([]);
  const [conteudos, setConteudos] = useState<Array<{ id: string; titulo: string }>>([]);
  const [carregado, setCarregado] = useState(false);
  const [novo, setNovo] = useState(false);
  const [editando, setEditando] = useState<EncontroCatequetico | null>(null);
  const [remarcando, setRemarcando] = useState<EncontroCatequetico | null>(null);
  const [cancelando, setCancelando] = useState<AlvoCancelamento | null>(null);
  const [erroForm, setErroForm] = useState('');

  const [aba, setAba] = useState<Aba>('proximos');
  const [busca, setBusca] = useState('');
  const [mes, setMes] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [chamada, setChamada] = useState<FiltroChamada>('');

  const carregar = useCallback(async () => {
    try {
      await listarEncontros(undefined, 100, 0);
    } catch (err) {
      console.error('Erro ao carregar encontros:', err);
    } finally {
      setCarregado(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void carregar();
    if (ehCatequista) return;
    // Turmas e conteúdos só servem ao formulário de criação/edição da coordenação.
    void (async () => {
      try {
        const [rt, rc] = await Promise.all([fetchWithAuth('/api/turmas?limit=100'), fetchWithAuth('/api/encontros/conteudos')]);
        if (rt.ok) {
          const d = await rt.json();
          setTurmas(Array.isArray(d) ? d : d.turmas || []);
        }
        if (rc.ok) {
          const d = await rc.json();
          setConteudos(Array.isArray(d) ? d : d.conteudos || []);
        }
      } catch (err) {
        console.error('Erro ao carregar turmas e conteúdos:', err);
      }
    })();
  }, [carregar, ehCatequista]);

  const agora = Date.now();
  const grupos = useMemo(() => {
    const ativos = encontros.filter((e) => !e.cancelado);
    return {
      proximos: ativos.filter((e) => new Date(e.data).getTime() > agora).sort((a, b) => +new Date(a.data) - +new Date(b.data)),
      realizados: ativos.filter((e) => new Date(e.data).getTime() <= agora).sort((a, b) => +new Date(b.data) - +new Date(a.data)),
      cancelados: encontros.filter((e) => e.cancelado).sort((a, b) => +new Date(b.data) - +new Date(a.data)),
    };
  }, [encontros, agora]);

  const pendentes = grupos.realizados.filter((e) => e.chamada && !e.chamada.semParticipantes && e.chamada.situacao !== 'CONCLUIDA').length;
  const doMes = encontros.filter((e) => !e.cancelado && chaveMes(e.data) === chaveMes(new Date().toISOString())).length;
  const proximo = grupos.proximos[0];

  const turmasDosEncontros = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const e of encontros) if (e.turma) mapa.set(e.turma.id, e.turma.nome);
    return [...mapa];
  }, [encontros]);
  const meses = useMemo(() => [...new Set(encontros.map((e) => chaveMes(e.data)))].sort().reverse(), [encontros]);

  const lista = grupos[aba].filter((e) => {
    if (turmaId && e.turmaId !== turmaId && e.turma?.id !== turmaId) return false;
    if (mes && chaveMes(e.data) !== mes) return false;
    if (chamada && !e.cancelado && e.chamada?.situacao !== chamada) return false;
    const texto = `${e.tema ?? ''} ${e.conteudo?.titulo ?? ''} ${e.turma?.nome ?? ''}`.toLowerCase();
    return texto.includes(busca.trim().toLowerCase());
  });
  const filtrando = !!(busca || mes || turmaId || chamada);

  const mensagemDe = (err: unknown, padrao: string) => (err instanceof Error ? err.message : padrao);

  const criar = async (data: CriarEncontroInput | AtualizarEncontroInput) => {
    try {
      setErroForm('');
      await criarEncontro(data as CriarEncontroInput);
      setNovo(false);
      toast({ title: 'Encontro criado', description: 'O encontro foi adicionado à lista.' });
      await carregar();
    } catch (err) {
      setErroForm(mensagemDe(err, 'Não foi possível criar o encontro.'));
    }
  };

  const salvarEdicao = async (data: CriarEncontroInput | AtualizarEncontroInput) => {
    if (!editando) return;
    try {
      setErroForm('');
      await atualizarEncontro(editando.id, data as AtualizarEncontroInput);
      setEditando(null);
      toast({ title: 'Encontro atualizado', description: 'As alterações foram salvas.' });
      await carregar();
    } catch (err) {
      setErroForm(mensagemDe(err, 'Não foi possível salvar o encontro.'));
    }
  };

  const salvarRemarcacao = async (encontro: EncontroCatequetico, dados: AtualizarEncontroInput) => {
    await atualizarEncontro(encontro.id, dados);
    setRemarcando(null);
    toast({ title: 'Encontro atualizado', description: 'A data e as observações foram salvas.' });
    await carregar();
  };

  const confirmarCancelamento = async (alvo: AlvoCancelamento, motivo: string) => {
    await cancelarEncontro(alvo.id, { motivo });
    setCancelando(null);
    toast({ title: 'Encontro cancelado', description: 'O histórico de frequência foi preservado.' });
    await carregar();
  };

  const abrirCancelamento = (e: EncontroCatequetico) =>
    setCancelando({ id: e.id, tema: e.tema, turmaNome: e.turma?.nome || 'turma sem nome', comChamada: (e.chamada?.registrados ?? 0) > 0 });

  // Com a chamada registrada, nenhum perfil altera data ou conteúdo (a API também recusa); tema e observações seguem editáveis.
  const bloquearDataEConteudo = (editando?.chamada?.registrados ?? 0) > 0;
  const algumDialogoAberto = novo || !!editando || !!remarcando || !!cancelando;

  return (
    <DashboardShell
      title="Encontros"
      description={ehCatequista ? 'Consulte os encontros das suas turmas, faça a chamada e remarque quando precisar.' : 'Crie, consulte e gerencie os encontros catequéticos.'}
    >
      {!ehCatequista && (
        <div className="flex justify-end">
          <Button onClick={() => { setErroForm(''); setNovo(true); }}>
            <Plus /> Novo encontro
          </Button>
        </div>
      )}

      {error && !algumDialogoAberto && <ErrorState message={error} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Próximo encontro" value={proximo ? dataCompleta(proximo.data) : '—'} hint={proximo ? `${hora(proximo.data)} · ${proximo.turma?.nome ?? ''}` : 'Nenhum agendado'} />
        <StatCard label="Chamadas pendentes" value={pendentes} tone={pendentes ? 'warning' : 'success'} hint="Encontros já realizados sem chamada completa" />
        <StatCard label="Encontros no mês" value={doMes} />
      </div>

      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="proximos">Próximos ({grupos.proximos.length})</TabsTrigger>
          <TabsTrigger value="realizados">Realizados ({grupos.realizados.length})</TabsTrigger>
          <TabsTrigger value="cancelados">Cancelados ({grupos.cancelados.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="pl-9" placeholder="Buscar por tema, conteúdo ou turma" aria-label="Buscar encontro" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select aria-label="Filtrar por mês" className="h-10 rounded-md border bg-background px-3 text-sm" value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m} value={m}>{rotuloMes(m)}</option>)}
        </select>
        {aba !== 'cancelados' && (
          <select aria-label="Filtrar por situação da chamada" className="h-10 rounded-md border bg-background px-3 text-sm" value={chamada} onChange={(e) => setChamada(e.target.value as FiltroChamada)}>
            <option value="">Toda situação de chamada</option>
            <option value="PENDENTE">Chamada pendente</option>
            <option value="PARCIAL">Chamada parcial</option>
            <option value="CONCLUIDA">Chamada concluída</option>
          </select>
        )}
        {turmasDosEncontros.length > 1 && (
          <select aria-label="Filtrar por turma" className="h-10 rounded-md border bg-background px-3 text-sm" value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
            <option value="">Todas as turmas</option>
            {turmasDosEncontros.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
        )}
        {filtrando && (
          <Button variant="ghost" size="sm" onClick={() => { setBusca(''); setMes(''); setTurmaId(''); setChamada(''); }}>Limpar filtros</Button>
        )}
      </div>

      {!carregado || (loading && encontros.length === 0) ? (
        <LoadingState label="Carregando encontros..." />
      ) : lista.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={filtrando ? 'Nenhum encontro com esses filtros' : aba === 'proximos' ? 'Nenhum encontro agendado' : aba === 'realizados' ? 'Nenhum encontro realizado' : 'Nenhum encontro cancelado'}
          description={filtrando ? 'Ajuste ou limpe os filtros.' : ehCatequista && aba === 'proximos' ? 'A coordenação cria os encontros da sua turma.' : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {lista.map((e) => {
            const aberta = !e.cancelado && e.chamada && !e.chamada.semParticipantes && e.chamada.situacao !== 'CONCLUIDA' && new Date(e.data).getTime() <= agora;
            return (
              <li key={e.id} className={`flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4 ${aberta ? 'border-l-4 border-l-amber-500' : ''}`}>
                <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-muted py-1 text-center">
                  <span className="text-xl font-bold leading-tight">{dia(e.data)}</span>
                  <span className="text-xs uppercase text-muted-foreground">{mesCurto(e.data)}</span>
                </div>
                <div className="min-w-48 flex-1 space-y-1">
                  <p className="font-semibold">{e.tema || e.conteudo?.titulo || 'Encontro'}</p>
                  <p className="text-sm text-muted-foreground">
                    {hora(e.data)} · {e.turma?.nome ?? 'Turma'}{e.conteudo?.titulo && e.tema ? ` · ${e.conteudo.titulo}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {e.cancelado ? (
                      <Badge variant="destructive">Cancelado</Badge>
                    ) : (
                      <>
                        <Badge variant="outline">{e.chamada?.semParticipantes ? 'Sem participantes' : (ROTULO_CHAMADA[e.chamada?.situacao ?? ''] ?? '—')}</Badge>
                        {new Date(e.data).getTime() <= agora && <ConfiabilidadeBadge chamada={e.chamada} />}
                      </>
                    )}
                  </div>
                  {e.observacoes && !e.cancelado && <p className="text-sm text-muted-foreground">Obs.: {e.observacoes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ehCatequista && aberta && (
                    <Button asChild size="sm"><Link to={`/catequista/registrar-frequencia?turmaId=${e.turmaId}&encontroId=${e.id}`}><ClipboardCheck /> Fazer chamada</Link></Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => navigate(`${baseRota}/encontros/${e.id}`)}><Eye /> Detalhes</Button>
                  {!e.cancelado && ehCatequista && (
                    <Button size="sm" variant="outline" onClick={() => setRemarcando(e)}><CalendarClock /> Remarcar / observações</Button>
                  )}
                  {!e.cancelado && !ehCatequista && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { setErroForm(''); setEditando(e); }}><Pencil /> Editar</Button>
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => abrirCancelamento(e)}><XCircle /> Cancelar</Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {encontros.length >= 100 && <p className="text-xs text-muted-foreground">Mostrando os 100 encontros mais recentes.</p>}

      <Dialog open={novo} onOpenChange={setNovo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo encontro</DialogTitle>
            <DialogDescription>Crie um novo encontro catequético</DialogDescription>
          </DialogHeader>
          <EncontroForm turmas={turmas} conteudos={conteudos} onSubmit={criar} onCancel={() => setNovo(false)} isLoading={loading} error={erroForm} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editando} onOpenChange={(aberto) => !aberto && setEditando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar encontro</DialogTitle>
            <DialogDescription>{editando?.turma?.nome ? `Turma ${editando.turma.nome}` : 'Altere os dados do encontro'}</DialogDescription>
          </DialogHeader>
          {editando && (
            <EncontroForm
              key={editando.id}
              initialData={editando}
              turmas={turmas}
              conteudos={conteudos}
              onSubmit={salvarEdicao}
              onCancel={() => setEditando(null)}
              isLoading={loading}
              error={erroForm}
              bloquearDataEConteudo={bloquearDataEConteudo}
            />
          )}
        </DialogContent>
      </Dialog>

      <RemarcarEncontroDialog encontro={remarcando} onClose={() => setRemarcando(null)} onSave={salvarRemarcacao} />
      <CancelarEncontroDialog alvo={cancelando} onClose={() => setCancelando(null)} onConfirm={confirmarCancelamento} />
    </DashboardShell>
  );
}
