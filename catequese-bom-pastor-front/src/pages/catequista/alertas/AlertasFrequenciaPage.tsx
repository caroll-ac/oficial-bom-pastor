import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { carregarAlertasFrequencia, type AlertasFrequencia } from "../minhas-turmas/tipos";

export default function AlertasFrequenciaPage() {
  const [dados, setDados] = useState<AlertasFrequencia | null>(null);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [situacao, setSituacao] = useState("");

  useEffect(() => {
    carregarAlertasFrequencia(api)
      .then(setDados)
      .catch((e) => setErro(e instanceof Error ? e.message : "Não foi possível carregar os alertas."));
  }, []);

  const turmas = useMemo(() => {
    const mapa = new Map<string, string>();
    dados?.itens.forEach((i) => mapa.set(i.turmaId, i.turmaNome));
    return [...mapa.entries()];
  }, [dados]);

  const itens = (dados?.itens ?? []).filter(
    (i) =>
      (!turmaId || i.turmaId === turmaId) &&
      (!situacao || i.situacao === situacao) &&
      (!busca.trim() || i.nome.toLowerCase().includes(busca.trim().toLowerCase())),
  );

  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title="Atenção à frequência" description="Catequizandos das suas turmas abaixo ou perto do limite de presença.">
      {erro && <ErrorState message={erro} />}
      {!dados && !erro && <LoadingState label="Carregando alertas..." />}
      {dados && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Abaixo do limite" value={dados.abaixo} tone={dados.abaixo ? "danger" : "default"} hint={`Presença abaixo de ${dados.limitePercentual}%`} />
            <StatCard label="Perto do limite" value={dados.proximos} tone={dados.proximos ? "warning" : "default"} hint={`Entre ${dados.limitePercentual}% e ${dados.limitePercentual + dados.margem - 1}%`} />
          </div>
          <p className="text-xs text-muted-foreground">
            Considera os encontros realizados e não cancelados, com no mínimo {dados.minimoRegistros} registros. Falta justificada conta como não presença. É um apoio ao acompanhamento, não uma reprovação.
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar catequizando" className="pl-9" aria-label="Buscar catequizando" />
            </div>
            {turmas.length > 1 && (
              <select value={turmaId} onChange={(e) => setTurmaId(e.target.value)} aria-label="Turma" className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Todas as turmas</option>
                {turmas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
              </select>
            )}
            <select value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Situação" className="h-10 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Todas as situações</option>
              <option value="ABAIXO">Abaixo do limite</option>
              <option value="PROXIMO">Perto do limite</option>
            </select>
          </div>

          {dados.itens.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="Nenhum alerta de frequência" description="Nenhum catequizando está abaixo ou perto do limite agora." />
          ) : itens.length === 0 ? (
            <EmptyState icon={Search} title="Nada encontrado" description="Ajuste a busca ou os filtros." />
          ) : (
            <Card>
              <CardContent className="p-0">
                <ul className="divide-y">
                  {itens.map((i) => {
                    const abaixo = i.situacao === "ABAIXO";
                    return (
                      <li key={i.catequizandoId} className={`flex flex-wrap items-center gap-3 border-l-4 px-4 py-3 ${abaixo ? "border-l-red-500" : "border-l-amber-400"}`}>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{i.nome}</p>
                          <p className="truncate text-xs text-muted-foreground">{i.turmaNome} · {i.faltas} falta{i.faltas === 1 ? "" : "s"} em {i.registros} encontros</p>
                          <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted" aria-hidden>
                            <div className={`h-full ${abaixo ? "bg-red-500" : "bg-amber-400"}`} style={{ width: `${i.percentualPresenca}%` }} />
                          </div>
                        </div>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${abaixo ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                          {i.percentualPresenca}% · {abaixo ? "Abaixo do limite" : "Perto do limite"}
                        </span>
                        <Button size="sm" variant="outline" asChild>
                          <Link to={`/catequista/minhas-turmas/${i.turmaId}`}>Abrir turma</Link>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </DashboardShell>
  );
}
