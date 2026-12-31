import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CalendarDays, ClipboardList, Eye, MessageCircle, RefreshCw, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Child = { id: string; nome: string; turma: string | null; matricula: { status: string; etapa: string } | null };
type Renewal = { id: string; catequizandoId: string; ano: number; status: string };
type Filho = { id: string | number; turmaId?: string | number | null; etapa?: { nome?: string } | null };
type Encontro = {
  id: string | number;
  data: string;
  tema?: string | null;
  turmaId?: string | number | null;
  turma?: { id?: string | number; nome?: string } | null;
  cancelado?: boolean;
};
type Resumo = { totalEncontros: number; presentes: number; percentual: number };

const renewalStatus: Record<string, string> = { PENDING: "Em análise", APPROVED: "Aprovada", REJECTED: "Rejeitada" };
const matriculaStatus: Record<string, string> = {
  PENDING: "Em análise", PENDENTE: "Em análise", APPROVED: "Aprovada", APROVADA: "Aprovada", REJECTED: "Rejeitada", REJEITADA: "Rejeitada",
};

function tone(label: string) {
  if (label === "Aprovada") return "border-emerald-300 bg-emerald-50 text-emerald-800";
  if (label === "Rejeitada") return "border-red-300 bg-red-50 text-red-800";
  return "border-amber-300 bg-amber-50 text-amber-800";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

export default function ParentDashboard() {
  const [children, setChildren] = useState<Child[]>([]);
  const [renewals, setRenewals] = useState<Renewal[]>([]);
  const [filhos, setFilhos] = useState<Filho[]>([]);
  const [encontros, setEncontros] = useState<Encontro[]>([]);
  const [resumos, setResumos] = useState<Record<string, Resumo>>({});
  const [unread, setUnread] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await api.get(`${API_ROUTES.renovacoes}/me`);
        if (!response.ok) throw new Error("Não foi possível carregar os dados da família.");
        const result: { catequizandos: Child[]; renovacoes: Renewal[] } = await response.json();
        if (active) { setChildren(result.catequizandos); setRenewals(result.renovacoes); }
        // Frequência calculada pelo backend (sem encontros cancelados, sem chamada pendente), um filho por vez
        const entradas = await Promise.all(result.catequizandos.map(async (child) => {
          try {
            const res = await api.get(`/api/frequencia/catequizando/${child.id}?limit=1`);
            if (!res.ok) return null;
            const body = await res.json();
            const r = body?.catequizando;
            return r ? ([child.id, { totalEncontros: Number(r.totalEncontros ?? 0), presentes: Number(r.presentes ?? 0), percentual: Number(r.percentual ?? 0) }] as const) : null;
          } catch { return null; }
        }));
        if (active) setResumos(Object.fromEntries(entradas.filter((e): e is [string, Resumo] => e !== null)));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally {
        if (active) setLoading(false);
      }
    }
    // Complementos (turma/etapa, encontros, mensagens): se falharem, o painel segue com o que já carregou.
    async function loadExtras() {
      const [filhosRes, encontrosRes, unreadRes] = await Promise.allSettled([
        api.get("/api/responsaveis/filhos/meus-filhos"),
        api.get("/api/encontros?limit=100"),
        api.get(`${API_ROUTES.comunicacao}/unread-count`),
      ]);
      if (!active) return;
      if (filhosRes.status === "fulfilled" && filhosRes.value.ok) {
        const body = await filhosRes.value.json().catch(() => null);
        const list = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
        if (active) setFilhos(list);
      }
      if (encontrosRes.status === "fulfilled" && encontrosRes.value.ok) {
        const body = await encontrosRes.value.json().catch(() => null);
        const list = body?.encontros ?? body?.data?.encontros ?? (Array.isArray(body?.data) ? body.data : []);
        if (active) setEncontros(Array.isArray(list) ? list : []);
      }
      if (unreadRes.status === "fulfilled" && unreadRes.value.ok) {
        const body: { total?: number } | null = await unreadRes.value.json().catch(() => null);
        if (active && typeof body?.total === "number") setUnread(body.total);
      }
    }
    void load();
    void loadExtras();
    return () => { active = false; };
  }, []);

  const cards = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return children.map((child) => {
      const filho = filhos.find((item) => String(item.id) === String(child.id));
      const turmaId = filho?.turmaId != null ? String(filho.turmaId) : null;
      const doFilho = encontros.filter((e) => !e.cancelado && turmaId !== null && String(e.turma?.id ?? e.turmaId) === turmaId);
      const proximo = doFilho
        .filter((e) => new Date(e.data) >= today)
        .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime())[0];
      const resumo = resumos[child.id];
      return {
        child,
        etapa: filho?.etapa?.nome ?? child.matricula?.etapa ?? null,
        proximo,
        registros: resumo?.totalEncontros ?? 0,
        presentes: resumo?.presentes ?? 0,
        percentual: resumo && resumo.totalEncontros > 0 ? resumo.percentual : null,
        renovacao: renewals.find((item) => item.catequizandoId === child.id),
      };
    });
  }, [children, filhos, encontros, renewals, resumos]);

  const emAnalise = renewals.filter((item) => item.status === "PENDING").length;

  return <DashboardShell items={PARENT_NAV_ITEMS} title="Área do responsável" description="Acompanhe sua família na catequese.">
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando dados da família..." /> : !error && <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label="Meus filhos" value={children.length} hint="catequizando(s) vinculado(s)" />
        <StatCard label="Mensagens não lidas" value={unread ?? "—"} tone={unread ? "warning" : "default"} hint={unread === null ? "Indisponível no momento" : undefined} />
        <StatCard label="Rematrículas em análise" value={emAnalise} hint={`${renewals.length} solicitação(ões) registrada(s)`} />
      </div>

      {(unread ?? 0) > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <Bell className="h-4 w-4 shrink-0" />
          <span className="flex-1">Você tem {unread} mensagem(ns) não lida(s).</span>
          <Button asChild size="sm" variant="outline"><Link to="/pais/comunicacao"><MessageCircle /> Abrir mensagens</Link></Button>
        </div>
      )}

      {cards.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum catequizando vinculado" description="Ainda não há matrícula vinculada à sua conta. Se você já matriculou alguém, entre em contato com a secretaria." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cards.map(({ child, etapa, proximo, registros, presentes, percentual, renovacao }) => {
            const situacao = child.matricula ? (matriculaStatus[child.matricula.status] ?? child.matricula.status) : null;
            return (
              <Card key={child.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <CardTitle className="text-lg">{child.nome}</CardTitle>
                    {situacao ? <Badge variant="outline" className={tone(situacao)}>Matrícula: {situacao}</Badge> : <Badge variant="secondary">Matrícula não vinculada</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1">
                    <dt className="text-muted-foreground">Etapa</dt><dd>{etapa ?? "—"}</dd>
                    <dt className="text-muted-foreground">Turma</dt><dd>{child.turma || "Ainda não alocado"}</dd>
                    <dt className="text-muted-foreground">Próximo encontro</dt>
                    <dd>{proximo ? `${formatDate(proximo.data)}${proximo.tema ? ` — ${proximo.tema}` : ""}` : "Nenhum encontro agendado"}</dd>
                    {renovacao && <><dt className="text-muted-foreground">Rematrícula {renovacao.ano}</dt><dd>{renewalStatus[renovacao.status] ?? renovacao.status}</dd></>}
                  </dl>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>Frequência</span>
                      <span>{percentual === null ? "Sem registros" : `${percentual}% (${presentes}/${registros})`}</span>
                    </div>
                    <Progress value={percentual ?? 0} aria-label={`Frequência de ${child.nome}`} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline"><Link to="/pais/filhos"><Eye /> Ver detalhes</Link></Button>
                    <Button asChild size="sm" variant="outline"><Link to={`/pais/frequencia/${child.id}`}><CalendarDays /> Consultar frequência</Link></Button>
                    <Button asChild size="sm" variant="outline"><Link to="/pais/renovacao"><RefreshCw /> Rematrícula</Link></Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <div className="flex justify-end"><Button asChild variant="ghost" size="sm"><Link to="/pais/encontros"><ClipboardList /> Ver todos os encontros</Link></Button></div>
    </>}
  </DashboardShell>;
}
