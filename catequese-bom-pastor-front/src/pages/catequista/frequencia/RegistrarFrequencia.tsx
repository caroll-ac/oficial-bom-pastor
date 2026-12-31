import { api, fetchWithAuth } from '@/lib/api';
import { mensagemDeErro } from '@/lib/turmasAdmin';
import { useState, useEffect, useRef } from 'react';
import { CalendarDays, ChevronDown, ClipboardCheck, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { FrequenciaForm } from '@/components/frequencia';
import { useFrequencia, type EncontroChamada } from '@/hooks/useFrequencia';
import { AvisoConfiabilidade, ConfiabilidadeBadge } from '@/components/frequencia/ConfiabilidadeChamada';
import { EmptyState, ErrorState } from '@/components/layout/PageStates';
import { DashboardShell } from '@/components/layout/DashboardShell';

interface Turma {
  id: string;
  nome: string;
  local: string | null;
  horario?: string | null;
  etapa?: { nome: string };
}

type Encontro = EncontroChamada;

const ROTULO_SITUACAO: Record<string, string> = { PENDENTE: 'Chamada pendente', PARCIAL: 'Chamada parcial', CONCLUIDA: 'Chamada concluída' };

/** Chamada digital: escolhe a turma e o encontro (já vem selecionado o que está pendente) e marca a presença. */
export function RegistrarFrequenciaPage() {
  const { loading, error, encontros, registrarFrequencia, listarEncontros } = useFrequencia();
  const { toast } = useToast();
  const [observacoes, setObservacoes] = useState('');
  const [observacoesSalvas, setObservacoesSalvas] = useState('');
  const [erroObs, setErroObs] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [maisRecentes, setMaisRecentes] = useState(false);
  const chamadaRef = useRef<HTMLDivElement>(null);
  const [salvandoObs, setSalvandoObs] = useState(false);

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const parametros = new URLSearchParams(window.location.search);
  // vindo de "Minhas turmas" ou de "Encontros", a turma (e o encontro) já chegam selecionados
  const [turmaId, setTurmaId] = useState<string>(() => parametros.get('turmaId') ?? '');
  const encontroDaUrl = useRef<string | null>(parametros.get('encontroId'));
  const [encontroSelecionado, setEncontroSelecionado] = useState<Encontro | null>(null);
  const [turmasLoading, setTurmasLoading] = useState(true);
  // turma para a qual a seleção automática do encontro já rodou (evita saltar sozinho para o próximo após salvar)
  const autoSelecionadoPara = useRef<string | null>(null);

  useEffect(() => {
    void carregarTurmas();
  }, []);

  useEffect(() => {
    if (turmaId) {
      autoSelecionadoPara.current = null;
      void carregarEncontros();
    } else {
      setEncontroSelecionado(null);
    }
    // as funções dependem apenas de turmaId e turmas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turmaId, turmas]);

  // Uma turma só: já fica selecionada
  useEffect(() => {
    if (!turmaId && turmas.length === 1) setTurmaId(turmas[0].id);
  }, [turmas, turmaId]);

  const disponiveis = encontros.filter((e) => !e.cancelado);

  // Encontro inicial: o da URL; senão o realizado mais recente com chamada em aberto
  useEffect(() => {
    if (!turmaId || autoSelecionadoPara.current === turmaId || encontros.length === 0) return;
    autoSelecionadoPara.current = turmaId;
    const daUrl = encontroDaUrl.current ? disponiveis.find((e) => e.id === encontroDaUrl.current) : undefined;
    encontroDaUrl.current = null;
    const agora = Date.now();
    const emAberto = disponiveis
      .filter((e) => new Date(e.data).getTime() <= agora && e.chamada.situacao !== 'CONCLUIDA' && !e.chamada.semParticipantes)
      .sort((a, b) => +new Date(b.data) - +new Date(a.data))[0];
    setEncontroSelecionado(daUrl ?? emAberto ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encontros, turmaId]);

  const carregarTurmas = async () => {
    try {
      setTurmasLoading(true);
      const response = await fetchWithAuth('/api/area-catequista/turmas');
      if (!response.ok) throw new Error('Erro ao carregar turmas');
      const data = await response.json();
      setTurmas(Array.isArray(data) ? data : (data?.turmas ?? []));
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarEncontros = async () => {
    if (!turmaId) return;
    try {
      await listarEncontros(turmaId);
    } catch (err) {
      console.error('Erro ao carregar encontros:', err);
    }
  };

  // Ao trocar de encontro, o campo de observações volta com o texto salvo dele
  useEffect(() => {
    const texto = encontroSelecionado?.observacoes ?? '';
    setObservacoes(texto);
    setObservacoesSalvas(texto);
    setErroObs('');
  }, [encontroSelecionado?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const salvarObservacoes = async () => {
    if (!encontroSelecionado) return;
    setSalvandoObs(true);
    setErroObs('');
    try {
      const resposta = await api.patch(`/api/encontros/${encontroSelecionado.id}`, { observacoes: observacoes.trim() });
      if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, 'Não foi possível salvar as observações.'));
      setObservacoes(observacoes.trim());
      setObservacoesSalvas(observacoes.trim());
      toast({ title: 'Observações salvas', description: 'A anotação do encontro foi atualizada.' });
    } catch (e) {
      setErroObs(e instanceof Error ? e.message : 'Não foi possível salvar as observações.');
      throw e;
    } finally {
      setSalvandoObs(false);
    }
  };

  const handleSubmitFrequencia = async (
    presencas: Array<{ catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO'; motivo?: string }>,
  ) => {
    if (!encontroSelecionado) throw new Error('Nenhum encontro selecionado');

    await registrarFrequencia(encontroSelecionado.id, presencas);
    // A observação do encontro digitada junto com a chamada também é salva (falha mostra o erro no campo)
    if (observacoes.trim() !== observacoesSalvas.trim()) await salvarObservacoes().catch(() => undefined);
    setEncontroSelecionado(null);
    // recarrega para refletir a nova situação da chamada (pendente/parcial/concluída)
    await listarEncontros(turmaId);
  };

  const turma = turmas.find((t) => t.id === turmaId);

  const dataHora = (iso: string) =>
    new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace('.,', ',');
  const estadoDe = (e: EncontroChamada) =>
    new Date(e.data).getTime() > Date.now()
      ? { texto: 'Agendado', classe: 'bg-gray-100 text-gray-700' }
      : e.chamada.semParticipantes
        ? { texto: 'Sem participantes', classe: 'bg-gray-100 text-gray-700' }
        : e.chamada.situacao === 'CONCLUIDA'
          ? { texto: 'Concluída', classe: 'bg-green-100 text-green-800' }
          : e.chamada.situacao === 'PARCIAL'
            ? { texto: `Parcial ${e.chamada.registrados}/${e.chamada.esperados}`, classe: 'bg-amber-100 text-amber-800' }
            : { texto: 'Pendente', classe: 'bg-red-100 text-red-800' };
  const agoraMs = Date.now();
  const passados = disponiveis.filter((e) => new Date(e.data).getTime() <= agoraMs).sort((x, y) => +new Date(y.data) - +new Date(x.data));
  const grupos = [
    { titulo: 'Pendentes', itens: passados.filter((e) => e.chamada.situacao !== 'CONCLUIDA' && !e.chamada.semParticipantes) },
    { titulo: 'Recentes', itens: passados.filter((e) => e.chamada.situacao === 'CONCLUIDA' || e.chamada.semParticipantes) },
    { titulo: 'Próximos', itens: disponiveis.filter((e) => new Date(e.data).getTime() > agoraMs).sort((x, y) => +new Date(x.data) - +new Date(y.data)) },
  ];
  // Escolher o encontro mostra a chamada de imediato (no celular, rola até ela)
  const selecionar = (e: EncontroChamada) => {
    setEncontroSelecionado(e);
    setTrocando(false);
    window.setTimeout(() => chamadaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const futuro = encontroSelecionado ? new Date(encontroSelecionado.data).getTime() > Date.now() : false;

  return (
    <DashboardShell title="Chamada digital" description="Marque a presença dos catequizandos no encontro.">
      {error && <ErrorState message={error} />}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="space-y-1">
            <label className="text-sm font-medium">Turma</label>
            <Select value={turmaId} onValueChange={(id) => { setEncontroSelecionado(null); setTrocando(false); setTurmaId(id); }} disabled={turmasLoading || turmas.length === 1}>
              <SelectTrigger aria-label="Turma" className="h-auto py-2">
                <SelectValue placeholder={turmasLoading ? 'Carregando...' : 'Selecione uma turma'}>
                  {turma && (
                    <span className="flex flex-col items-start text-left">
                      <span className="font-medium">{turma.nome}</span>
                      <span className="text-xs text-muted-foreground">{[turma.etapa?.nome, turma.local].filter(Boolean).join(' · ')}</span>
                    </span>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {turmas.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    <span className="flex flex-col">
                      <span className="font-medium">{t.nome}</span>
                      <span className="text-xs text-muted-foreground">{[t.etapa?.nome, t.local].filter(Boolean).join(' · ')}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {turmaId && disponiveis.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium">Encontro</p>
              {encontroSelecionado && !trocando ? (
                <button type="button" onClick={() => setTrocando(true)} className="flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted">
                  <span className="truncate">{dataHora(encontroSelecionado.data)} · {encontroSelecionado.tema || encontroSelecionado.conteudo?.titulo || 'Sem tema'}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">Trocar <ChevronDown className="h-4 w-4" aria-hidden /></span>
                </button>
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-md border">
                  {grupos.map((g) => g.itens.length > 0 && (
                    <div key={g.titulo}>
                      <p className="sticky top-0 bg-muted/60 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">{g.titulo} ({g.itens.length})</p>
                      <ul>
                        {(g.titulo === 'Recentes' && !maisRecentes ? g.itens.slice(0, 5) : g.itens).map((e) => {
                          const ativo = encontroSelecionado?.id === e.id;
                          const estado = estadoDe(e);
                          return (
                            <li key={e.id}>
                              <button
                                type="button"
                                aria-pressed={ativo}
                                onClick={() => selecionar(e)}
                                className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 border-l-2 px-3 py-2 text-left text-sm hover:bg-muted/60 ${ativo ? 'border-l-primary bg-primary/5' : 'border-l-transparent'}`}
                              >
                                <span className="min-w-36 font-medium">{dataHora(e.data)}</span>
                                <span className="min-w-0 flex-1 truncate text-muted-foreground">{e.tema || e.conteudo?.titulo || 'Sem tema'}</span>
                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${estado.classe}`}>{estado.texto}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {g.titulo === 'Recentes' && g.itens.length > 5 && (
                        <button type="button" onClick={() => setMaisRecentes((v) => !v)} className="w-full px-3 py-2 text-left text-xs text-primary hover:underline">
                          {maisRecentes ? 'Mostrar menos' : `Mostrar mais ${g.itens.length - 5}`}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!turmaId && !turmasLoading && (
        <EmptyState icon={ClipboardCheck} title="Escolha uma turma" description="Selecione a turma para ver os encontros e fazer a chamada." />
      )}

      {turmaId && disponiveis.length === 0 && !loading && (
        <EmptyState
          icon={CalendarDays}
          title="Nenhum encontro disponível para esta turma"
          description="Os encontros são criados pela coordenação. Fale com ela para agendar o próximo."
        />
      )}

      {turmaId && disponiveis.length > 0 && !encontroSelecionado && (
        <EmptyState icon={ClipboardCheck} title="Selecione um encontro" description="Escolha o encontro acima para fazer ou corrigir a chamada." />
      )}

      {encontroSelecionado && (
        <Card ref={chamadaRef} className="scroll-mt-20">
          <CardContent className="flex flex-wrap items-center gap-4 pt-6">
            <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-muted py-1 text-center">
              <span className="text-xl font-bold leading-tight">{new Date(encontroSelecionado.data).toLocaleDateString('pt-BR', { day: '2-digit' })}</span>
              <span className="text-xs uppercase text-muted-foreground">{new Date(encontroSelecionado.data).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
            </div>
            <div className="min-w-48 flex-1 space-y-1">
              <p className="text-lg font-semibold">{encontroSelecionado.tema || encontroSelecionado.conteudo?.titulo || 'Encontro'}</p>
              <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                <span>{new Date(encontroSelecionado.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                {turma && <span>{turma.nome}</span>}
                {turma?.local && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{turma.local}</span>}
              </p>
              <div className="flex flex-wrap gap-1">
                <Badge variant="outline">{ROTULO_SITUACAO[encontroSelecionado.chamada.situacao] ?? '—'}</Badge>
                <ConfiabilidadeBadge chamada={encontroSelecionado.chamada} />
                {futuro && <Badge variant="secondary">Ainda não realizado</Badge>}
              </div>
            </div>
            <div className="w-full space-y-2">
              <label htmlFor="obs-encontro" className="text-sm font-medium">Observações do encontro</label>
              <Textarea
                id="obs-encontro"
                rows={2}
                maxLength={2000}
                placeholder="Ex.: encontro mais curto por causa do feriado; atividade de campo"
                value={observacoes}
                disabled={salvandoObs}
                onChange={(e) => setObservacoes(e.target.value)}
              />
              {erroObs && <p role="alert" className="text-sm text-destructive">{erroObs}</p>}
              {observacoes.trim() !== observacoesSalvas.trim() && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" disabled={salvandoObs} onClick={() => void salvarObservacoes().catch(() => undefined)}>
                    {salvandoObs ? 'Salvando...' : 'Salvar observações'}
                  </Button>
                  <span className="text-xs text-muted-foreground">Também são salvas ao salvar a chamada.</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {encontroSelecionado && <AvisoConfiabilidade chamada={encontroSelecionado.chamada} />}

      {/* Participantes = quem era da turma na data do encontro (a API aplica a mesma regra na gravação). */}
      {encontroSelecionado && encontroSelecionado.catequizandos.length === 0 && (
        <EmptyState title="Sem participantes" description="Nenhum catequizando estava vinculado a esta turma na data do encontro." />
      )}

      {encontroSelecionado && encontroSelecionado.catequizandos.length > 0 && (
        <FrequenciaForm
          key={encontroSelecionado.id}
          encontroId={encontroSelecionado.id}
          // presenças já registradas voltam preenchidas; quem está pendente fica sem marcação
          initialPresencas={encontroSelecionado.catequizandos
            .filter((c) => c.presenca !== null)
            .map((c) => ({ catequizandoId: c.id, status: c.presenca as 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO', motivo: c.motivo ?? undefined }))}
          catequizandos={encontroSelecionado.catequizandos.map((c) => ({ id: c.id, nome: c.nome }))}
          onSubmit={handleSubmitFrequencia}
          onCancel={() => setEncontroSelecionado(null)}
          loading={loading}
        />
      )}
    </DashboardShell>
  );
}
