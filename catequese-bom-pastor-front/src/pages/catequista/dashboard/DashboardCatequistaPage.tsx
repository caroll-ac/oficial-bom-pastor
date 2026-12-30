import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarDays, ClipboardCheck, MapPin, MessageCircle, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useEncontros, type EncontroCatequetico } from "@/hooks/useEncontros";
import { api } from "@/lib/api";
import { contarNaoLidas } from "@/lib/comunicacao";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { carregarAlertasFrequencia, carregarTurmasDoCatequista, dataBr, type AlertasFrequencia, type TurmaCatequista } from "../minhas-turmas/tipos";

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(".,", ",");
const temaDe = (e: EncontroCatequetico) => e.tema || e.conteudo?.titulo || "Sem tema";

export default function DashboardCatequistaPage() {
  const { encontros, listarEncontros } = useEncontros();
  const [turmas, setTurmas] = useState<TurmaCatequista[]>([]);
  const [alertas, setAlertas] = useState<AlertasFrequencia | null>(null);
  const [naoLidas, setNaoLidas] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const [t] = await Promise.all([carregarTurmasDoCatequista(api), listarEncontros(undefined, 100, 0)]);
      setTurmas(t);
      setNaoLidas(await contarNaoLidas());
      // o alerta é complementar: se falhar, o restante do painel continua funcionando
      setAlertas(await carregarAlertasFrequencia(api).catch(() => null));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar o painel.");
    } finally {
      setCarregando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const { proximos, pendentes } = useMemo(() => {
    const agora = Date.now();
    const ativos = encontros.filter((e) => !e.cancelado);
    return {
      proximos: ativos.filter((e) => +new Date(e.data) >= agora).sort((a, b) => +new Date(a.data) - +new Date(b.data)),
      // chamada vinda da composição histórica do backend; encontro sem elegíveis não entra
      pendentes: ativos
        .filter((e) => +new Date(e.data) < agora && e.chamada && !e.chamada.semParticipantes && e.chamada.situacao !== "CONCLUIDA")
        .sort((a, b) => +new Date(b.data) - +new Date(a.data)),
    };
  }, [encontros]);

  const totalAlunos = turmas.reduce((n, t) => n + t.catequizandos.length, 0);
  const proximo = proximos[0];

  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title="Painel do catequista" description="Suas turmas, encontros e chamadas em um só lugar.">
      {erro && <ErrorState message={erro} />}
      {carregando ? (
        <LoadingState label="Carregando painel..." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Minhas turmas" value={turmas.length} />
            <StatCard label="Catequizandos atuais" value={totalAlunos} />
            <StatCard label="Chamadas pendentes" value={pendentes.length} tone={pendentes.length ? "warning" : "default"} />
            <StatCard
              label="Próximo encontro"
              value={proximo ? new Date(proximo.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—"}
              hint={proximo ? `${proximo.turma?.nome ?? ""} · ${new Date(proximo.data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Nenhum agendado"}
            />
          </div>

          {alertas && alertas.itens.length > 0 && (
            <Card className="border-amber-300 bg-amber-50/60">
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4" aria-hidden />
                    Atenção à frequência: {alertas.abaixo} abaixo do limite · {alertas.proximos} perto do limite
                  </p>
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/catequista/alertas-frequencia">Ver todos</Link>
                  </Button>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {alertas.itens.slice(0, 5).map((i) => (
                    <li key={i.catequizandoId}>
                      <Link
                        to={`/catequista/minhas-turmas/${i.turmaId}`}
                        className={`inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 text-xs hover:bg-muted ${i.situacao === "ABAIXO" ? "border-red-300" : "border-amber-300"}`}
                      >
                        <span className="font-medium">{i.nome}</span>
                        <span className={i.situacao === "ABAIXO" ? "font-semibold text-red-700" : "font-semibold text-amber-700"}>{i.percentualPresenca}%</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4" aria-hidden /> Chamadas pendentes</span>
                  {pendentes.length > 0 && <Badge variant="secondary">{pendentes.length}</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {pendentes.length === 0 ? (
                  <p className="rounded-md bg-muted/50 px-3 py-4 text-center text-sm text-muted-foreground">Tudo em dia: nenhuma chamada pendente.</p>
                ) : (
                  <ul className="divide-y">
                    {pendentes.slice(0, 5).map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{e.turma?.nome ?? "Turma"} · {dataBr(e.data)}</p>
                          <p className="truncate text-xs text-muted-foreground">{temaDe(e)}</p>
                        </div>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.chamada?.situacao === "PARCIAL" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>
                          {e.chamada?.situacao === "PARCIAL" ? `Parcial ${e.chamada.registrados}/${e.chamada.esperados}` : "Pendente"}
                        </span>
                        <Button size="sm" asChild>
                          <Link to={`/catequista/registrar-frequencia?turmaId=${e.turmaId}&encontroId=${e.id}`}>Registrar frequência</Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                {pendentes.length > 5 && (
                  <Button variant="link" size="sm" asChild className="mt-1 px-0">
                    <Link to="/catequista/encontros">Ver todas ({pendentes.length})</Link>
                  </Button>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4" aria-hidden /> Próximos encontros</CardTitle>
              </CardHeader>
              <CardContent>
                {proximos.length === 0 ? (
                  <p className="rounded-md bg-muted/50 px-3 py-4 text-center text-sm text-muted-foreground">Nenhum encontro agendado. A coordenação cria os encontros.</p>
                ) : (
                  <ul className="divide-y">
                    {proximos.slice(0, 5).map((e) => {
                      const local = e.local || e.turma?.local;
                      return (
                        <li key={e.id} className="flex flex-wrap items-center gap-2 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{dataHora(e.data)}</p>
                            <p className="truncate text-xs text-muted-foreground">{e.turma?.nome ?? "Turma"} · {temaDe(e)}</p>
                            {local && <p className="flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin className="h-3 w-3" aria-hidden />{local}</p>}
                          </div>
                          <Button size="sm" variant="outline" asChild>
                            <Link to={`/catequista/encontros/${e.id}`}>Visualizar encontro</Link>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4" aria-hidden /> Minhas turmas</CardTitle>
              </CardHeader>
              <CardContent>
                {turmas.length === 0 ? (
                  <EmptyState icon={Users} title="Nenhuma turma vinculada" description="Peça à coordenação para vincular você a uma turma." />
                ) : (
                  <ul className="divide-y">
                    {turmas.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{t.nome}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[t.etapa?.nome, `${t.catequizandos.length} catequizando${t.catequizandos.length === 1 ? "" : "s"}`, t.horario].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        {typeof t.frequenciaMedia === "number" && <Badge variant="outline">Freq. {t.frequenciaMedia}%</Badge>}
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/catequista/minhas-turmas/${t.id}`}>Abrir turma</Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base"><MessageCircle className="h-4 w-4" aria-hidden /> Comunicação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {naoLidas === null ? "Acesse suas mensagens." : naoLidas === 0 ? "Nenhuma mensagem não lida." : `${naoLidas} mensagem${naoLidas === 1 ? "" : "ns"} não lida${naoLidas === 1 ? "" : "s"}.`}
                </p>
                <Button asChild variant={naoLidas ? "default" : "outline"} className="w-full">
                  <Link to="/comunicacao">Abrir Comunicação</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
