import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, UserPlus, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { ConfiabilidadeBadge, type ChamadaInfo } from "@/components/frequencia/ConfiabilidadeChamada";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CorrigirEtapaDialog, type AlvoCorrecaoEtapa } from "@/components/turmas/CorrigirEtapaDialog";
import { DesvincularTurmaDialog, type AlvoDesvinculo } from "@/components/turmas/DesvincularTurmaDialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { SELECT_CLASS, TURMAS_ADMIN_BASE, useTurmasRota, listarTurmasAdmin, mensagemDeErro, situacaoTurma, type Item, type TurmaAdmin } from "@/lib/turmasAdmin";

type EncontroResumo = { id: string; data: string; tema?: string | null; conteudo?: { titulo?: string } | null; cancelado?: boolean; chamada?: ChamadaInfo };
type Estatisticas = {
  totalEncontros: number; encontrosCancelados: number; totalRegistros: number; percentualPresenca: number;
  chamadas: { pendentes: number; parciais: number; concluidas: number };
  porCatequizando: Array<{ catequizandoId: string; nome: string; presentes: number; ausentes: number; justificados: number; total: number; percentualPresenca: number }>;
};

const rotuloChamada: Record<string, string> = { PENDENTE: "Chamada pendente", PARCIAL: "Chamada parcial", CONCLUIDA: "Chamada concluída" };
const data = (valor: string) => { const d = new Date(valor); return Number.isNaN(d.getTime()) ? valor : d.toLocaleDateString("pt-BR"); };

function Carregavel<T>({ estado, vazio, children }: { estado: { carregando: boolean; erro: string; dados: T | null }; vazio?: ReactNode; children: (dados: T) => ReactNode }) {
  if (estado.carregando) return <LoadingState />;
  if (estado.erro) return <ErrorState message={estado.erro} />;
  if (!estado.dados) return vazio ?? null;
  return <>{children(estado.dados)}</>;
}

function useRecurso<T>(url: string | null, extrair: (corpo: unknown) => T) {
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string; dados: T | null }>({ carregando: false, erro: "", dados: null });
  useEffect(() => {
    if (!url) return;
    let active = true;
    setEstado({ carregando: true, erro: "", dados: null });
    (async () => {
      try {
        const response = await api.get(url);
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar"));
        const dados = extrair(await response.json());
        if (active) setEstado({ carregando: false, erro: "", dados });
      } catch (err) {
        if (active) setEstado({ carregando: false, erro: err instanceof Error ? err.message : "Falha de conexão.", dados: null });
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);
  return estado;
}

export default function DetalheTurma() {
  const rota = useTurmasRota();
  const { id = "" } = useParams<{ id: string }>();
  const [turma, setTurma] = useState<TurmaAdmin | null>(null);
  const [catequistas, setCatequistas] = useState<Item[]>([]);
  const [alunos, setAlunos] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busy, setBusy] = useState(false);
  const [aba, setAba] = useState("geral");
  const [catequistaId, setCatequistaId] = useState("");
  const [alunoId, setAlunoId] = useState("");
  // Remanejamento: destinos = turmas ativas da mesma etapa (a API também valida a compatibilidade).
  type Destino = { id: string; nome: string; etapa: { id: string }; _count?: { catequizandos: number } };
  const [remanejando, setRemanejando] = useState<Item | null>(null);
  const [destinos, setDestinos] = useState<Destino[]>([]);
  const [destinoId, setDestinoId] = useState("");
  const [carregandoDestinos, setCarregandoDestinos] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erroRemanejar, setErroRemanejar] = useState("");
  const [matriculaDoAluno, setMatriculaDoAluno] = useState<string | null>(null);
  const [corrigindo, setCorrigindo] = useState<AlvoCorrecaoEtapa | null>(null);
  const [desvinculando, setDesvinculando] = useState<AlvoDesvinculo | null>(null);
  const [removerCatequista, setRemoverCatequista] = useState<Item | null>(null);

  async function removerDaTurma() {
    if (!removerCatequista || busy) return;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api.delete(`${TURMAS_ADMIN_BASE}/${id}/catequistas/${removerCatequista.id}`);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível remover o catequista."));
      setAviso(`${removerCatequista.nome} foi removido(a) da turma.`);
      setRemoverCatequista(null);
      try { await carregar(); } catch { setError("Catequista removido, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setRemoverCatequista(null); setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  async function abrirRemanejamento(aluno: Item) {
    setRemanejando(aluno); setDestinoId(""); setConfirmando(false); setErroRemanejar(""); setDestinos([]);
    setCarregandoDestinos(true); setMatriculaDoAluno(null);
    try {
      // complementar: id da matrícula, necessário para corrigir a etapa
      void api.get(`/api/catequizandos/${aluno.id}`).then(async (r) => { if (r.ok) { const c = await r.json(); setMatriculaDoAluno(c.matriculaId ? String(c.matriculaId) : null); } }).catch(() => undefined);
      const response = await api.get("/api/turmas?limit=100");
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar as turmas."));
      const corpo = await response.json();
      const lista: Destino[] = corpo.data?.turmas ?? corpo.turmas ?? [];
      const atual = lista.find((t) => String(t.id) === id);
      setDestinos(lista.filter((t) => String(t.id) !== id && atual && t.etapa?.id === atual.etapa?.id));
    } catch (err) { setErroRemanejar(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setCarregandoDestinos(false); }
  }

  async function remanejar() {
    if (!remanejando || !destinoId || busy) return;
    setBusy(true); setErroRemanejar("");
    try {
      const response = await api.put(`/api/catequizandos/${remanejando.id}/turma`, { turmaId: destinoId });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível remanejar o catequizando."));
      const destino = destinos.find((t) => t.id === destinoId);
      setAviso(`${remanejando.nome} foi remanejado para a turma ${destino?.nome ?? ""}.`.replace(" .", "."));
      setRemanejando(null);
      try { await carregar(); } catch { setError("Remanejamento salvo, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setErroRemanejar(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  const carregar = useCallback(async () => {
    const [lista, resCat, resAlunos] = await Promise.all([
      listarTurmasAdmin(), api.get(`${TURMAS_ADMIN_BASE}/catequistas`), api.get(`${TURMAS_ADMIN_BASE}/catequizandos-disponiveis`),
    ]);
    if (!resCat.ok || !resAlunos.ok) throw new Error("Não foi possível carregar catequistas e catequizandos disponíveis.");
    setTurma(lista.find((t) => t.id === id) ?? null);
    setCatequistas(await resCat.json()); setAlunos(await resAlunos.json());
  }, [id]);

  useEffect(() => {
    let active = true;
    carregar().catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [carregar]);

  const encontros = useRecurso<EncontroResumo[]>(aba === "encontros" ? `/api/encontros?turmaId=${id}&limit=50` : null, (c) => (c as { encontros?: EncontroResumo[] })?.encontros ?? []);
  const frequencia = useRecurso<Estatisticas>(aba === "frequencia" ? `/api/frequencia/turma/${id}/estatisticas` : null, (c) => c as Estatisticas);

  async function vincular(event: FormEvent, caminho: string, corpo: object, mensagem: string, limpar: () => void) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api.post(`${TURMAS_ADMIN_BASE}/${id}/${caminho}`, corpo);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar"));
      limpar(); setAviso(mensagem);
      try { await carregar(); } catch { setError("Vínculo salvo, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  const voltar = <div><Button asChild variant="ghost" size="sm"><Link to={rota}><ArrowLeft /> Voltar para turmas</Link></Button></div>;

  if (loading) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Turma" description="Gerenciar turma">{voltar}<LoadingState label="Carregando turma..." /></DashboardShell>;
  if (!turma) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Turma" description="Gerenciar turma">{voltar}{error && <ErrorState message={error} />}{!error && <EmptyState icon={Users} title="Turma não encontrada" description="A turma não existe ou foi removida." />}</DashboardShell>;

  const situacao = situacaoTurma(turma);
  return <DashboardShell items={ADMIN_NAV_ITEMS} title={turma.nome} description={`${turma.etapa.nome} · ${turma.ano}`}>
    {voltar}
    {error && <ErrorState message={error} />}
    {aviso && <SuccessState message={aviso} />}
    <Tabs value={aba} onValueChange={setAba}>
      <TabsList className="h-auto flex-wrap justify-start">
        <TabsTrigger value="geral">Informações gerais</TabsTrigger>
        <TabsTrigger value="catequistas">Catequistas ({turma.catequistas.length})</TabsTrigger>
        <TabsTrigger value="catequizandos">Catequizandos ({turma.catequizandos.length})</TabsTrigger>
        <TabsTrigger value="encontros">Encontros</TabsTrigger>
        <TabsTrigger value="frequencia">Frequência</TabsTrigger>
      </TabsList>

      <TabsContent value="geral" className="mt-4"><Card><CardHeader><CardTitle className="text-lg">Informações gerais</CardTitle></CardHeader><CardContent>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Nome</dt><dd className="font-medium">{turma.nome}</dd></div>
          <div><dt className="text-muted-foreground">Etapa</dt><dd className="font-medium">{turma.etapa.nome}</dd></div>
          <div><dt className="text-muted-foreground">Ano</dt><dd className="font-medium">{turma.ano}</dd></div>
          <div><dt className="text-muted-foreground">Horário</dt><dd className="font-medium">{turma.horario || "—"}</dd></div>
          <div><dt className="text-muted-foreground">Local</dt><dd className="font-medium">{turma.local || "—"}</dd></div>
          <div><dt className="text-muted-foreground">Situação</dt><dd><Badge variant="outline">{situacao}</Badge></dd></div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">A edição dos dados da turma ainda não está disponível: o sistema só permite cadastrar e vincular.</p>
      </CardContent></Card></TabsContent>

      <TabsContent value="catequistas" className="mt-4 space-y-4"><Card><CardHeader><CardTitle className="text-lg">Catequistas da turma</CardTitle></CardHeader><CardContent className="space-y-4">
        {turma.catequistas.length === 0 ? <EmptyState icon={Users} title="Nenhum catequista vinculado" /> : (
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Nome</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader><TableBody>
            {turma.catequistas.map((c) => <TableRow key={c.id}><TableCell className="font-medium">{c.nome}</TableCell><TableCell className="text-right"><Button size="sm" variant="outline" disabled={busy} onClick={() => setRemoverCatequista(c)}>Remover</Button></TableCell></TableRow>)}
          </TableBody></Table></div>)}
        <form className="flex flex-wrap items-end gap-3 border-t pt-4" onSubmit={(e) => vincular(e, "catequistas", { catequistaId }, "Catequista vinculado.", () => setCatequistaId(""))}>
          <div className="min-w-[14rem] flex-1 space-y-2"><Label htmlFor="vinc-cat">Vincular catequista</Label>
            <select id="vinc-cat" required className={SELECT_CLASS} value={catequistaId} onChange={(e) => setCatequistaId(e.target.value)}>
              <option value="">Selecione</option>{catequistas.filter((c) => !turma.catequistas.some((x) => x.id === c.id)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select></div>
          <Button disabled={busy || !catequistaId}><UserPlus /> Vincular</Button>
        </form>
      </CardContent></Card></TabsContent>

      <TabsContent value="catequizandos" className="mt-4"><Card><CardHeader><CardTitle className="text-lg">Catequizandos da turma</CardTitle><CardDescription>Use "Remanejar" para transferir um catequizando para outra turma da mesma etapa. As presenças já registradas permanecem na turma anterior.</CardDescription><div><Button asChild size="sm" variant="outline"><Link to="/coordenador/atribuir-turma"><ExternalLink /> Atribuir catequizandos às turmas</Link></Button></div></CardHeader><CardContent className="space-y-4">
        {turma.catequizandos.length === 0 ? <EmptyState icon={Users} title="Nenhum catequizando vinculado" /> : (
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Nome</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader><TableBody>
            {turma.catequizandos.map((c) => <TableRow key={c.id}><TableCell className="font-medium">{c.nome}</TableCell><TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => void abrirRemanejamento(c)}>Remanejar</Button> <Button size="sm" variant="outline" onClick={() => setDesvinculando({ id: c.id, nome: c.nome, turmaNome: turma.nome })}>Desvincular da turma</Button></TableCell></TableRow>)}
          </TableBody></Table></div>)}
        <form className="flex flex-wrap items-end gap-3 border-t pt-4" onSubmit={(e) => vincular(e, "catequizandos", { catequizandoId: alunoId }, "Catequizando vinculado.", () => setAlunoId(""))}>
          <div className="min-w-[14rem] flex-1 space-y-2"><Label htmlFor="vinc-aluno">Vincular catequizando sem turma</Label>
            <select id="vinc-aluno" required className={SELECT_CLASS} value={alunoId} onChange={(e) => setAlunoId(e.target.value)}>
              <option value="">Selecione</option>{alunos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select></div>
          <Button disabled={busy || !alunoId}><UserPlus /> Vincular</Button>
        </form>
      </CardContent></Card></TabsContent>

      <TabsContent value="encontros" className="mt-4"><Card><CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0"><CardTitle className="text-lg">Encontros</CardTitle>
        <Button asChild size="sm" variant="outline"><Link to="/coordenador/encontros"><ExternalLink /> Gerenciar encontros</Link></Button></CardHeader><CardContent>
        <Carregavel estado={encontros}>{(lista) => lista.length === 0 ? <EmptyState title="Nenhum encontro registrado" description="Os encontros desta turma aparecerão aqui." /> : (
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Tema</TableHead><TableHead className="hidden md:table-cell">Conteúdo</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader><TableBody>
            {lista.map((e) => <TableRow key={e.id}>
              <TableCell>{data(e.data)}</TableCell><TableCell>{e.tema || "—"}</TableCell><TableCell className="hidden md:table-cell">{e.conteudo?.titulo || "—"}</TableCell>
              <TableCell>{e.cancelado ? <Badge variant="destructive">Cancelado</Badge> : <div className="flex flex-wrap gap-1"><Badge variant="outline">{rotuloChamada[e.chamada?.situacao ?? ""] ?? "—"}</Badge><ConfiabilidadeBadge chamada={e.chamada} /></div>}</TableCell>
              <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`/coordenador/encontros/${e.id}`}>Abrir</Link></Button></TableCell>
            </TableRow>)}
          </TableBody></Table></div>)}</Carregavel>
      </CardContent></Card></TabsContent>

      <TabsContent value="frequencia" className="mt-4 space-y-4">
        <Carregavel estado={frequencia}>{(f) => <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Encontros realizados" value={f.totalEncontros} hint={f.encontrosCancelados ? `${f.encontrosCancelados} cancelado(s) fora da conta` : undefined} />
            <StatCard label="Registros de presença" value={f.totalRegistros} />
            <StatCard label="Presença da turma" value={`${f.percentualPresenca}%`} tone="success" />
            <StatCard label="Chamadas pendentes" value={f.chamadas.pendentes} tone={f.chamadas.pendentes ? "warning" : "default"} hint={`${f.chamadas.parciais} parcial(is)`} />
          </div>
          <Card><CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0"><CardTitle className="text-lg">Frequência por catequizando</CardTitle>
            <Button asChild size="sm" variant="outline"><Link to="/coordenador/analisar-frequencia"><ExternalLink /> Análise completa</Link></Button></CardHeader><CardContent>
            {f.porCatequizando.length === 0 ? <EmptyState title="Sem registros de frequência" description="Assim que uma chamada for feita, os números aparecerão aqui." /> : (
              <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Catequizando</TableHead><TableHead className="text-center">Presenças</TableHead><TableHead className="text-center">Faltas</TableHead><TableHead className="hidden sm:table-cell text-center">Justificadas</TableHead><TableHead className="text-center">Presença</TableHead></TableRow></TableHeader><TableBody>
                {f.porCatequizando.map((c) => <TableRow key={c.catequizandoId}><TableCell className="font-medium">{c.nome || `#${c.catequizandoId}`}</TableCell><TableCell className="text-center">{c.presentes}</TableCell><TableCell className="text-center">{c.ausentes}</TableCell><TableCell className="hidden text-center sm:table-cell">{c.justificados}</TableCell><TableCell className="text-center font-medium">{c.percentualPresenca}%</TableCell></TableRow>)}
              </TableBody></Table></div>)}
          </CardContent></Card>
        </>}</Carregavel>
      </TabsContent>
    </Tabs>
    <Dialog open={!!remanejando} onOpenChange={(aberto) => { if (!aberto && !busy) setRemanejando(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Remanejar catequizando</DialogTitle><DialogDescription>{remanejando?.nome} · turma atual: {turma.nome}</DialogDescription></DialogHeader>
        {erroRemanejar && <ErrorState message={erroRemanejar} />}
        {carregandoDestinos ? <LoadingState label="Carregando turmas..." /> : confirmando ? (
          <p className="text-sm">Confirma transferir <strong>{remanejando?.nome}</strong> de {turma.nome} para <strong>{destinos.find((t) => t.id === destinoId)?.nome}</strong>? As presenças já registradas permanecem nos encontros da turma anterior.</p>
        ) : destinos.length === 0 ? (
          !erroRemanejar && <ErrorState message="Não há outra turma ativa da mesma etapa para receber este catequizando." />
        ) : (
          <div className="space-y-2"><Label htmlFor="turma-destino">Turma de destino ({turma.etapa.nome})</Label>
            <select id="turma-destino" className={SELECT_CLASS} value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
              <option value="">Selecione a turma</option>
              {destinos.map((t) => <option key={t.id} value={t.id}>{t.nome}{t._count ? ` (${t._count.catequizandos} catequizando(s))` : ""}</option>)}
            </select></div>
        )}
        <DialogFooter>
          {!confirmando && matriculaDoAluno && remanejando && (
            <Button variant="ghost" className="sm:mr-auto" disabled={busy} onClick={() => { setCorrigindo({ matriculaId: matriculaDoAluno, nome: remanejando.nome, etapaAtual: { id: "", nome: turma.etapa.nome }, turmaAtual: { id, nome: turma.nome } }); setRemanejando(null); }}>Corrigir etapa</Button>
          )}
          <Button variant="outline" disabled={busy} onClick={() => (confirmando ? setConfirmando(false) : setRemanejando(null))}>{confirmando ? "Voltar" : "Cancelar"}</Button>
          {confirmando ? <Button disabled={busy} onClick={() => void remanejar()}>{busy ? "Salvando..." : "Confirmar remanejamento"}</Button>
            : <Button disabled={!destinoId} onClick={() => setConfirmando(true)}>Continuar</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <DesvincularTurmaDialog alvo={desvinculando} onClose={() => setDesvinculando(null)} onDone={(mensagem) => { setDesvinculando(null); setAviso(mensagem); void carregar().catch(() => setError("Catequizando desvinculado, mas não foi possível atualizar os dados. Recarregue a página.")); }} />
    <CorrigirEtapaDialog alvo={corrigindo} onClose={() => setCorrigindo(null)} onDone={(mensagem) => { setCorrigindo(null); setAviso(mensagem); void carregar().catch(() => setError("Etapa corrigida, mas não foi possível atualizar os dados. Recarregue a página.")); }} />
    <Dialog open={!!removerCatequista} onOpenChange={(aberto) => { if (!aberto && !busy) setRemoverCatequista(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Remover catequista da turma</DialogTitle><DialogDescription>{removerCatequista?.nome} · {turma.nome}</DialogDescription></DialogHeader>
        <p className="text-sm">Confirma remover <strong>{removerCatequista?.nome}</strong> desta turma? Ele(a) perde o acesso à turma. Encontros e frequência já registrados não são alterados.</p>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setRemoverCatequista(null)}>Cancelar</Button>
          <Button variant="destructive" disabled={busy} onClick={() => void removerDaTurma()}>{busy ? "Removendo..." : "Confirmar remoção"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </DashboardShell>;
}
