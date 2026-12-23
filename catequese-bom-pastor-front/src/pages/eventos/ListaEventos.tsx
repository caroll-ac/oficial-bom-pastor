import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { EVENTOS_ADMIN_BASE, formatarDataHora, useEventosRota, type EventoAdmin } from "@/lib/eventosAdmin";
import { SELECT_CLASS, mensagemDeErro } from "@/lib/turmasAdmin";

type Periodo = "proximos" | "passados" | "todos";
const GERAL = "__geral__";

export default function ListaEventos() {
  const rota = useEventosRota();
  const navigate = useNavigate();
  const { state } = useLocation() as { state?: { aviso?: string } };
  const [eventos, setEventos] = useState<EventoAdmin[]>([]);
  const [turmas, setTurmas] = useState<{ id: string; nome: string }[]>([]);
  const [turmaId, setTurmaId] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("proximos");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await api.get("/api/turmas?limit=100").catch(() => null);
      if (response?.ok) {
        const corpo = await response.json();
        setTurmas(Array.isArray(corpo) ? corpo : (corpo?.turmas ?? []));
      }
    })();
  }, []);

  // O servidor filtra por turma; "geral" e período são aplicados sobre o resultado (no máximo 500 eventos).
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");
    void (async () => {
      try {
        const query = turmaId && turmaId !== GERAL ? `?turmaId=${encodeURIComponent(turmaId)}` : "";
        const response = await api.get(`${EVENTOS_ADMIN_BASE}${query}`);
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar os eventos"));
        const dados: EventoAdmin[] = await response.json();
        if (ativo) setEventos(dados);
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar os eventos");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [turmaId]);

  const visiveis = useMemo(() => {
    const agora = Date.now();
    return eventos
      .filter((e) => turmaId !== GERAL || e.turmaId === null)
      .filter((e) => periodo === "todos" || (periodo === "proximos" ? new Date(e.dataEvento).getTime() >= agora : new Date(e.dataEvento).getTime() < agora))
      .sort((a, b) => (periodo === "passados" ? -1 : 1) * (new Date(a.dataEvento).getTime() - new Date(b.dataEvento).getTime()));
  }, [eventos, turmaId, periodo]);

  const proximos = eventos.filter((e) => new Date(e.dataEvento).getTime() >= Date.now()).length;

  return (
    <DashboardShell title="Cronograma e eventos" description="Consulte, crie e edite os eventos da catequese.">
      <div className="space-y-4">
        {state?.aviso && <SuccessState message={state.aviso} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Eventos cadastrados" value={eventos.length} />
          <StatCard label="Próximos eventos" value={proximos} tone={proximos ? "success" : "default"} />
          <StatCard label="Gerais" value={eventos.filter((e) => e.turmaId === null).length} hint="Sem turma específica" />
        </div>

        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="ev-turma">Turma</Label>
              <select id="ev-turma" className={SELECT_CLASS} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
                <option value="">Todas</option>
                <option value={GERAL}>Somente gerais</option>
                {turmas.map((t) => (
                  <option key={t.id} value={t.id}>{t.nome}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ev-periodo">Período</Label>
              <select id="ev-periodo" className={SELECT_CLASS} value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
                <option value="proximos">Próximos</option>
                <option value="passados">Passados</option>
                <option value="todos">Todos</option>
              </select>
            </div>
            <div className="flex flex-wrap items-end gap-2 sm:justify-end">
              <Button variant="outline" asChild>
                <Link to="/coordenador/encontros">Encontros das turmas</Link>
              </Button>
              <Button asChild>
                <Link to={`${rota}/novo`}>
                  <Plus className="mr-2 h-4 w-4" /> Novo evento
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {erro && <ErrorState message={erro} />}
        {carregando ? (
          <LoadingState label="Carregando eventos..." />
        ) : !erro && visiveis.length === 0 ? (
          <EmptyState title="Nenhum evento encontrado" description="Ajuste os filtros ou crie um novo evento." />
        ) : (
          !erro && (
            <div className="overflow-x-auto rounded-md border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data e hora</TableHead>
                    <TableHead>Evento</TableHead>
                    <TableHead>Turma</TableHead>
                    <TableHead>Local</TableHead>
                    <TableHead>Presença</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visiveis.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap">{formatarDataHora(e.dataEvento)}</TableCell>
                      <TableCell className="font-medium">{e.titulo}</TableCell>
                      <TableCell>{e.turma?.nome ?? <Badge variant="secondary">Geral</Badge>}</TableCell>
                      <TableCell>{e.local || "—"}</TableCell>
                      <TableCell>{e.obrigatorio ? "Obrigatória" : "Opcional"}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => navigate(`${rota}/${e.id}`)}>Gerenciar</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        )}
      </div>
    </DashboardShell>
  );
}
