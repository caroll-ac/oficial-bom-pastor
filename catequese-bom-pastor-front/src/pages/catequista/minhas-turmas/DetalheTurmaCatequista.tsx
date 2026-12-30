import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ClipboardCheck, Search, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { ConfiabilidadeBadge } from "@/components/frequencia/ConfiabilidadeChamada";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { MapaFrequencia } from "./MapaFrequencia";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import {
  BASE_AREA,
  carregarTurmasDoCatequista,
  dataBr,
  dataHoraBr,
  rotuloChamada,
  tomFrequencia,
  type AlunoTurma,
  type EncontroTurma,
  type Movimentacao,
  type TurmaCatequista,
} from "./tipos";

type DetalheAluno = AlunoTurma & { telefoneEmergencia: string | null };

function ChamadaBadges({ encontro }: { encontro: EncontroTurma }) {
  if (encontro.cancelado) return <Badge variant="destructive">Cancelado</Badge>;
  return (
    <div className="flex flex-wrap gap-1">
      <Badge variant="outline">{encontro.chamada.semParticipantes ? "Sem participantes" : (rotuloChamada[encontro.chamada.situacao] ?? "—")}</Badge>
      <ConfiabilidadeBadge chamada={encontro.chamada} />
    </div>
  );
}

const contar = (e: EncontroTurma) => {
  let p = 0, f = 0, j = 0;
  for (const c of [...(e.catequizandos ?? []), ...(e.registrosForaDoVinculo ?? [])]) {
    if (c.presenca === "PRESENTE") p++;
    else if (c.presenca === "AUSENTE") f++;
    else if (c.presenca === "JUSTIFICADO") j++;
  }
  const total = p + f + j;
  return { p, f, j, pct: total ? Math.round((p / total) * 100) : null };
};
const nomeMes = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

/** Detalhe de uma turma do catequista: visão geral, catequizandos, encontros e frequência. */
export default function DetalheTurmaCatequista() {
  const { turmaId = "" } = useParams();
  const [turma, setTurma] = useState<TurmaCatequista | null>(null);
  const [encontros, setEncontros] = useState<EncontroTurma[] | null>(null);
  const [movimentacoes, setMovimentacoes] = useState<Movimentacao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [erroEncontros, setErroEncontros] = useState("");
  const [aba, setAba] = useState("catequizandos");
  const [busca, setBusca] = useState("");
  const [soFaltas, setSoFaltas] = useState(false);
  const [buscaHist, setBuscaHist] = useState("");
  const [mes, setMes] = useState("");
  const [aluno, setAluno] = useState<AlunoTurma | null>(null);
  const [detalhe, setDetalhe] = useState<DetalheAluno | null>(null);
  const [erroDetalhe, setErroDetalhe] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      // A API devolve só as turmas vinculadas ao catequista: turma de outro catequista simplesmente não aparece.
      const turmas = await carregarTurmasDoCatequista(api);
      const atual = turmas.find((t) => t.id === turmaId) ?? null;
      setTurma(atual);
      if (atual) {
        const resposta = await api.get(`/api/frequencia/encontros?turmaId=${encodeURIComponent(atual.id)}&limit=100`);
        if (resposta.ok) {
          const dados = await resposta.json();
          setEncontros(dados.encontros ?? []);
          setMovimentacoes(dados.movimentacoes ?? []);
        } else {
          setErroEncontros("Não foi possível carregar os encontros desta turma.");
          setEncontros([]);
        }
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar a turma.");
    } finally {
      setCarregando(false);
    }
  }, [turmaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function abrirDetalhe(a: AlunoTurma) {
    setAluno(a);
    setDetalhe(null);
    setErroDetalhe("");
    const resposta = await api.get(`${BASE_AREA}/turmas/${turmaId}/catequizandos/${a.id}`);
    if (resposta.ok) setDetalhe(await resposta.json());
    else setErroDetalhe("Não foi possível carregar os detalhes deste catequizando.");
  }

  // Faltas e presença por catequizando (encontros realizados e não cancelados; mesma fórmula do mapa)
  const totaisPorAluno = useMemo(() => {
    const mapa = new Map<string, { presencas: number; faltas: number; justificadas: number }>();
    for (const e of encontros ?? []) {
      if (e.cancelado || new Date(e.data).getTime() > Date.now()) continue;
      for (const c of [...(e.catequizandos ?? []), ...(e.registrosForaDoVinculo ?? [])]) {
        if (!c.presenca) continue;
        const t = mapa.get(c.id) ?? { presencas: 0, faltas: 0, justificadas: 0 };
        if (c.presenca === "PRESENTE") t.presencas++;
        else if (c.presenca === "AUSENTE") t.faltas++;
        else t.justificadas++;
        mapa.set(c.id, t);
      }
    }
    return mapa;
  }, [encontros]);

  const resumo = useMemo(() => {
    const agora = Date.now();
    const lista = encontros ?? [];
    const realizados = lista.filter((e) => !e.cancelado && new Date(e.data).getTime() < agora && !e.chamada.semParticipantes);
    const conta = (s: string) => realizados.filter((e) => e.chamada.situacao === s).length;
    return {
      total: lista.filter((e) => !e.cancelado).length,
      cancelados: lista.filter((e) => e.cancelado).length,
      pendentes: conta("PENDENTE"),
      parciais: conta("PARCIAL"),
      concluidas: conta("CONCLUIDA"),
      legadas: realizados.filter((e) => e.chamada.confiabilidade === "LEGADA").length,
      revisao: realizados.filter((e) => e.chamada.confiabilidade === "NECESSITA_REVISAO").length,
    };
  }, [encontros]);

  const voltar = <Button asChild variant="ghost" size="sm" className="w-fit"><Link to="/catequista/minhas-turmas"><ArrowLeft /> Minhas turmas</Link></Button>;

  if (carregando) return <DashboardShell items={CATECHIST_NAV_ITEMS} title="Turma" description="Detalhes da turma">{voltar}<LoadingState label="Carregando turma..." /></DashboardShell>;
  if (!turma) {
    return (
      <DashboardShell items={CATECHIST_NAV_ITEMS} title="Turma" description="Detalhes da turma">
        {voltar}
        {erro ? <ErrorState message={erro} /> : <EmptyState icon={Users} title="Turma não encontrada" description="A turma não existe ou não está vinculada à sua conta." />}
      </DashboardShell>
    );
  }

  const linhas = turma.catequizandos
    .filter((c) => c.nome.toLowerCase().includes(busca.trim().toLowerCase()))
    .map((c) => {
      const t = totaisPorAluno.get(c.id);
      const registradas = t ? t.presencas + t.faltas + t.justificadas : 0;
      return { c, t, pct: t && registradas > 0 ? Math.round((t.presencas / registradas) * 100) : null };
    })
    .filter(({ t }) => !soFaltas || (t?.faltas ?? 0) > 0);
  const meses = [...new Map((encontros ?? []).map((e) => [e.data.slice(0, 7), nomeMes(e.data)] as const)).entries()];
  const historico = (encontros ?? []).filter(
    (e) =>
      (!mes || e.data.slice(0, 7) === mes) &&
      `${e.tema ?? ""} ${e.conteudo?.titulo ?? ""}`.toLowerCase().includes(buscaHist.trim().toLowerCase()),
  );
  const dadas = (encontros ?? []).filter((e) => !e.cancelado && new Date(e.data).getTime() < Date.now() && !e.chamada.semParticipantes);
  const pcts = dadas.map((e) => contar(e).pct).filter((p): p is number => p !== null);
  const histResumo = { dadas: dadas.length, media: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null };
  const proximo = turma.proximoEncontro;
  const lista = encontros ?? [];
  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title={turma.nome} description={`${turma.etapa.nome} · ${turma.ano}`}>
      {voltar}
      <Tabs value={aba} onValueChange={setAba}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="catequizandos">Catequizandos ({turma.catequizandos.length})</TabsTrigger>
          <TabsTrigger value="frequencia">Frequência</TabsTrigger>
          <TabsTrigger value="historico">Histórico de encontros</TabsTrigger>
          <TabsTrigger value="geral">Visão geral</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Catequizandos" value={turma.catequizandos.length} />
            <StatCard label="Encontros" value={resumo.total} hint={resumo.cancelados ? `${resumo.cancelados} cancelado(s)` : undefined} />
            <StatCard label="Chamadas pendentes" value={resumo.pendentes + resumo.parciais} tone={resumo.pendentes + resumo.parciais ? "warning" : "success"} hint="Pendentes e parciais de encontros realizados" />
            <StatCard label="Próximo encontro" value={proximo ? dataBr(proximo.data) : "—"} hint={proximo ? (proximo.tema ?? undefined) : "Nenhum agendado"} />
          </div>
          <Card><CardHeader><CardTitle className="text-lg">Informações gerais</CardTitle></CardHeader><CardContent>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Nome</dt><dd className="font-medium">{turma.nome}</dd></div>
              <div><dt className="text-muted-foreground">Etapa</dt><dd className="font-medium">{turma.etapa.nome}</dd></div>
              <div><dt className="text-muted-foreground">Ano</dt><dd className="font-medium">{turma.ano}</dd></div>
              <div><dt className="text-muted-foreground">Horário</dt><dd className="font-medium">{turma.horario || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Local</dt><dd className="font-medium">{turma.local || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Próximo encontro</dt><dd className="font-medium">{proximo ? dataHoraBr(proximo.data) : "—"}</dd></div>
            </dl>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="catequizandos" className="mt-4"><Card><CardHeader><CardTitle className="text-lg">Lista de catequizandos</CardTitle>
          <CardDescription>Lista atual da turma. Os detalhes de cada catequizando abrem sob demanda.</CardDescription></CardHeader><CardContent className="space-y-4">
          {turma.catequizandos.length === 0 ? <EmptyState icon={Users} title="Nenhum catequizando vinculado" /> : (<>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-52 flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input className="pl-9" placeholder="Buscar catequizando" aria-label="Buscar catequizando" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={soFaltas} onChange={(e) => setSoFaltas(e.target.checked)} /> Só com faltas</label>
              <Button asChild size="sm" className="ml-auto"><Link to={`/catequista/registrar-frequencia?turmaId=${turma.id}`}><ClipboardCheck /> Fazer chamada</Link></Button>
            </div>
            {linhas.length === 0 ? <EmptyState icon={Search} title="Nenhum catequizando encontrado" description="Ajuste a busca ou o filtro." /> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Situação</TableHead><TableHead className="min-w-40">Frequência</TableHead><TableHead className="text-center">Faltas</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader><TableBody>
              {linhas.map(({ c, t, pct }) => <TableRow key={c.id}>
                <TableCell className="font-medium">{c.nome}</TableCell>
                <TableCell>{c.situacao ? <Badge variant="outline">{c.situacao}</Badge> : "—"}</TableCell>
                <TableCell>{pct === null ? "—" : (
                  <div className="flex items-center gap-2" title={`${pct}% de presença`}>
                    <div className="h-2 w-24 overflow-hidden rounded-full bg-muted"><div className={`h-full ${pct < 75 ? "bg-red-500" : pct < 85 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} /></div>
                    <span className={`text-sm font-semibold ${pct < 75 ? "text-red-700" : ""}`}>{pct}%</span>
                  </div>)}</TableCell>
                <TableCell className={`text-center ${t && t.faltas > 0 ? "font-bold text-red-700" : "text-muted-foreground"}`}>{t ? t.faltas : "—"}</TableCell>
                <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => void abrirDetalhe(c)}>Ver perfil</Button></TableCell>
              </TableRow>)}
            </TableBody></Table></div>)}</>)}
        </CardContent></Card></TabsContent>

        <TabsContent value="historico" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Aulas dadas" value={histResumo.dadas} />
            <StatCard label="Frequência média" value={histResumo.media === null ? "—" : `${histResumo.media}%`} tone={histResumo.media !== null && histResumo.media < 75 ? "danger" : "default"} />
            <StatCard label="Chamadas pendentes" value={resumo.pendentes + resumo.parciais} tone={resumo.pendentes + resumo.parciais ? "warning" : "success"} />
          </div>
          <Card><CardHeader><CardTitle className="text-lg">Histórico de encontros</CardTitle></CardHeader><CardContent className="space-y-4">
            {erroEncontros && <ErrorState message={erroEncontros} />}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-52 flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input className="pl-9" placeholder="Buscar por tema ou conteúdo" aria-label="Buscar encontro" value={buscaHist} onChange={(e) => setBuscaHist(e.target.value)} />
              </div>
              <select aria-label="Filtrar por mês" className="h-10 rounded-md border bg-background px-3 text-sm" value={mes} onChange={(e) => setMes(e.target.value)}>
                <option value="">Todos os meses</option>
                {meses.map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}
              </select>
            </div>
            {historico.length === 0 ? <EmptyState title="Nenhum encontro encontrado" description="Os encontros desta turma aparecerão aqui." /> : (
              <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Tema / conteúdo</TableHead><TableHead>Presença</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader><TableBody>
                {historico.map((e) => { const n = contar(e); return <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap">{dataHoraBr(e.data)}</TableCell>
                  <TableCell><div className="font-medium">{e.tema || e.conteudo?.titulo || "—"}</div>{e.tema && e.conteudo?.titulo && <div className="text-xs text-muted-foreground">{e.conteudo.titulo}</div>}</TableCell>
                  <TableCell>{e.cancelado || n.pct === null ? "—" : (
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">{n.p} P</span>
                      <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700">{n.f} F</span>
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">{n.j} J</span>
                      <span className={`rounded-full border px-2 py-0.5 font-semibold ${tomFrequencia(n.pct)}`}>{n.pct}%</span>
                    </div>)}</TableCell>
                  <TableCell><ChamadaBadges encontro={e} /></TableCell>
                  <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`/catequista/encontros/${e.id}`}>Ver detalhes</Link></Button></TableCell>
                </TableRow>; })}
              </TableBody></Table></div>)}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="frequencia" className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Chamadas pendentes" value={resumo.pendentes} tone={resumo.pendentes ? "warning" : "success"} />
            <StatCard label="Chamadas parciais" value={resumo.parciais} tone={resumo.parciais ? "warning" : "success"} />
            <StatCard label="Chamadas concluídas" value={resumo.concluidas} />
          </div>
          {(resumo.legadas > 0 || resumo.revisao > 0) && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {resumo.legadas > 0 && `${resumo.legadas} chamada(s) de histórico legado (composição da turma estimada). `}
              {resumo.revisao > 0 && `${resumo.revisao} chamada(s) necessitam revisão. `}
              A situação considera quem estava na turma na data de cada encontro.
            </p>
          )}
          <MapaFrequencia encontros={lista} alunosAtuais={turma.catequizandos} movimentacoes={movimentacoes.filter((m) => m.turmaId === turma.id)} />
          <Button asChild><Link to={`/catequista/registrar-frequencia?turmaId=${turma.id}`}><ClipboardCheck /> Fazer chamada</Link></Button>
        </TabsContent>
      </Tabs>

      <Dialog open={aluno !== null} onOpenChange={(aberto) => !aberto && setAluno(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{aluno?.nome}</DialogTitle><DialogDescription>Perfil do catequizando nesta turma.</DialogDescription></DialogHeader>
          {erroDetalhe && <ErrorState message={erroDetalhe} />}
          {!erroDetalhe && !detalhe && <LoadingState label="Carregando..." />}
          {detalhe && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Nascimento</dt><dd className="font-medium">{new Date(detalhe.dataNascimento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</dd></div>
              <div><dt className="text-muted-foreground">Situação</dt><dd className="font-medium">{detalhe.situacao || "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted-foreground">Telefone de emergência</dt><dd className="font-medium">{detalhe.telefoneEmergencia || "Não informado"}</dd></div>
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
