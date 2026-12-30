import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ClipboardCheck, Clock, MapPin, Search, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { carregarTurmasDoCatequista, dataHoraBr, tomFrequencia, type TurmaCatequista } from "./tipos";

/** Listagem das turmas vinculadas ao catequista (a API já filtra pelo vínculo do usuário). */
export default function MinhasTurmasPage() {
  const [turmas, setTurmas] = useState<TurmaCatequista[] | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    let ativo = true;
    carregarTurmasDoCatequista(api)
      .then((lista) => ativo && setTurmas(lista))
      .catch((e: unknown) => ativo && setErro(e instanceof Error ? e.message : "Não foi possível carregar suas turmas."));
    return () => {
      ativo = false;
    };
  }, []);

  const resumo = useMemo(() => {
    const lista = turmas ?? [];
    const comMedia = lista.filter((t) => typeof t.frequenciaMedia === "number");
    return {
      ativas: lista.filter((t) => t.ativa !== false).length,
      alunos: lista.reduce((soma, t) => soma + t.catequizandos.length, 0),
      media: comMedia.length ? Math.round(comMedia.reduce((s, t) => s + (t.frequenciaMedia as number), 0) / comMedia.length) : null,
    };
  }, [turmas]);
  const filtradas = (turmas ?? []).filter((t) => `${t.nome} ${t.etapa.nome}`.toLowerCase().includes(busca.trim().toLowerCase()));

  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title="Minhas turmas" description="Turmas atualmente vinculadas à sua conta.">
      {erro && <ErrorState message={erro} />}
      {!erro && turmas === null && <LoadingState label="Carregando turmas..." />}
      {turmas && turmas.length === 0 && (
        <EmptyState icon={Users} title="Nenhuma turma vinculada" description="Quando a coordenação vincular você a uma turma, ela aparecerá aqui." />
      )}
      {turmas && turmas.length > 0 && (
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <StatCard label="Turmas ativas" value={resumo.ativas} />
          <StatCard label="Catequizandos" value={resumo.alunos} />
          <StatCard label="Frequência média geral" value={resumo.media === null ? "—" : `${resumo.media}%`} tone={resumo.media !== null && resumo.media < 75 ? "danger" : "default"} />
        </div>
      )}
      {turmas && turmas.length > 1 && (
        <div className="relative mb-4 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="pl-9" placeholder="Buscar turma ou etapa" aria-label="Buscar turma" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      )}
      {turmas && turmas.length > 0 && filtradas.length === 0 && <EmptyState icon={Search} title="Nenhuma turma encontrada" description="Ajuste a busca." />}
      {turmas && turmas.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtradas.map((turma) => (
            <Card key={turma.id} className="flex flex-col">
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                  {turma.nome}
                  {turma.ativa === false && <Badge variant="outline">Inativa</Badge>}
                  {typeof turma.frequenciaMedia === "number" && (
                    <span className={`ml-auto rounded-full border px-2 py-0.5 text-xs font-semibold ${tomFrequencia(turma.frequenciaMedia)}`}>Frequência média {turma.frequenciaMedia}%</span>
                  )}
                </CardTitle>
                <p className="text-sm text-muted-foreground">{turma.etapa.nome} · {turma.ano}</p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" aria-hidden /><dt className="sr-only">Horário</dt><dd>{turma.horario || "Horário não informado"}</dd></div>
                  <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted-foreground" aria-hidden /><dt className="sr-only">Local</dt><dd>{turma.local || "Local não informado"}</dd></div>
                  <div className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" aria-hidden /><dt className="sr-only">Catequizandos</dt><dd>{turma.catequizandos.length} catequizando(s)</dd></div>
                  <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden /><dt className="sr-only">Próximo encontro</dt>
                    <dd>{turma.proximoEncontro ? `Próximo encontro: ${dataHoraBr(turma.proximoEncontro.data)}` : "Nenhum encontro agendado"}</dd></div>
                </dl>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" className="flex-1"><Link to={`/catequista/minhas-turmas/${turma.id}`}><Users /> Ver catequizandos</Link></Button>
                  <Button asChild className="flex-1"><Link to={`/catequista/registrar-frequencia?turmaId=${turma.id}`}><ClipboardCheck /> Fazer chamada</Link></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
