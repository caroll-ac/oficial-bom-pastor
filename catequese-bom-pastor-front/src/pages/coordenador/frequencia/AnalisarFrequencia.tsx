import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FrequenciaTable, FrequenciaStats, FrequenciaFilters } from "@/components/frequencia";
import { CorrigirFrequenciaDialog, type RegistroCorrecao, type StatusFrequencia } from "@/components/frequencia/CorrigirFrequenciaDialog";
import { useFrequencia } from "@/hooks/useFrequencia";
import { AlertTriangle } from "lucide-react";
import { fetchWithAuth } from "@/lib/api";
import { SELECT_CLASS } from "@/lib/turmasAdmin";

interface Turma {
  id: string;
  nome: string;
  local?: string;
}

type StatusFiltro = "PRESENTE" | "AUSENTE" | "JUSTIFICADO" | "TODOS";

export function AnalisarFrequenciaPage() {
  const { loading, error, frequencias, estatisticas, listarFrequenciaTurma, carregarEstatisticasTurma, atualizarFrequencia } = useFrequencia();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  // O Dashboard abre esta análise já na turma desejada (?turmaId=).
  const [searchParams] = useSearchParams();
  const [turmaId, setTurmaId] = useState(searchParams.get("turmaId") ?? "");
  const [turmasLoading, setTurmasLoading] = useState(true);
  const [turmasErro, setTurmasErro] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<StatusFiltro>("TODOS");
  const [corrigindo, setCorrigindo] = useState<RegistroCorrecao | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    const carregarTurmas = async () => {
      try {
        setTurmasLoading(true);
        const response = await fetchWithAuth("/api/turmas?limit=100");
        if (!response.ok) throw new Error("Erro ao carregar turmas");
        const data = await response.json();
        // a API devolve { total, turmas }
        setTurmas(Array.isArray(data) ? data : (data?.turmas ?? []));
      } catch (err) {
        setTurmasErro(err instanceof Error ? err.message : "Erro ao carregar turmas");
      } finally {
        setTurmasLoading(false);
      }
    };
    void carregarTurmas();
  }, []);

  const carregarFrequencias = useCallback(async () => {
    if (!turmaId) return;
    try {
      await Promise.all([listarFrequenciaTurma(turmaId), carregarEstatisticasTurma(turmaId)]);
    } catch (err) {
      console.error("Erro ao carregar frequências:", err);
    }
    // o hook devolve funções novas a cada render; recarrega apenas quando a turma muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turmaId]);

  useEffect(() => {
    void carregarFrequencias();
  }, [carregarFrequencias]);

  const corrigir = async (id: string, status: StatusFrequencia, motivo?: string) => {
    await atualizarFrequencia(id, status, motivo);
    // recarrega registros e indicadores a partir do servidor
    await Promise.all([listarFrequenciaTurma(turmaId), carregarEstatisticasTurma(turmaId)]);
    setSucesso("Frequência corrigida. Os indicadores foram atualizados.");
  };

  // Estatísticas vêm do servidor (toda a turma), e não da página de registros exibida na tabela.
  const stats = {
    totalAulas: estatisticas?.totalEncontros ?? 0,
    totalPresentes: estatisticas?.presentes ?? 0,
    totalAusentes: estatisticas?.ausentes ?? 0,
    totalJustificados: estatisticas?.justificados ?? 0,
    percentualPresenca: estatisticas?.percentualPresenca ?? 0,
    percentualFaltas: estatisticas?.percentualFaltas ?? 0,
    percentualJustificados: estatisticas?.percentualJustificados ?? 0,
  };

  return (
    <DashboardShell title="Frequência por turma" description="Selecione uma turma e consulte a frequência detalhada.">
      <div className="space-y-4">
        <div className="max-w-md space-y-2">
          <Label htmlFor="turma-frequencia">Turma</Label>
          <select
            id="turma-frequencia"
            className={SELECT_CLASS}
            value={turmaId}
            disabled={turmasLoading}
            onChange={(e) => {
              setTurmaId(e.target.value);
              setFilterStatus("TODOS");
              setSucesso(null);
            }}
          >
            <option value="">{turmasLoading ? "Carregando..." : "Selecione uma turma"}</option>
            {turmas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
                {t.local ? ` (${t.local})` : ""}
              </option>
            ))}
          </select>
        </div>

        {turmasErro && <ErrorState message={turmasErro} />}
        {error && <ErrorState message={error} />}
        {sucesso && <SuccessState message={sucesso} />}

        {!turmaId ? (
          !turmasLoading && !turmasErro && (
            <EmptyState title="Selecione uma turma" description="Os indicadores e registros de frequência aparecem aqui." />
          )
        ) : loading && !estatisticas ? (
          <LoadingState label="Carregando frequência..." />
        ) : (
          <Tabs defaultValue="resumo" className="space-y-4">
            <TabsList>
              <TabsTrigger value="resumo">Resumo</TabsTrigger>
              <TabsTrigger value="registros">Registros detalhados</TabsTrigger>
            </TabsList>

            <TabsContent value="resumo" className="space-y-4">
              {estatisticas && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    label="Encontros realizados"
                    value={estatisticas.totalEncontros}
                    hint={estatisticas.encontrosCancelados > 0 ? `${estatisticas.encontrosCancelados} cancelado(s) fora da conta` : undefined}
                  />
                  <StatCard label="Registros de presença" value={estatisticas.totalRegistros} />
                  <StatCard label="Presença da turma" value={`${estatisticas.percentualPresenca}%`} tone="success" />
                  <StatCard
                    label="Chamadas pendentes"
                    value={estatisticas.chamadas.pendentes}
                    tone={estatisticas.chamadas.pendentes ? "warning" : "default"}
                    hint={`${estatisticas.chamadas.concluidas} concluída(s) · ${estatisticas.chamadas.parciais} parcial(is)`}
                  />
                </div>
              )}

              {estatisticas?.confiabilidade && (estatisticas.confiabilidade.legadas > 0 || estatisticas.confiabilidade.necessitamRevisao > 0) && (
                <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <p>
                    {estatisticas.confiabilidade.legadas > 0 && `${estatisticas.confiabilidade.legadas} chamada(s) de histórico legado (composição da turma estimada: anterior ao controle de vínculos ou dependente de vínculo legado sem início conhecido). `}
                    {estatisticas.confiabilidade.necessitamRevisao > 0 && `${estatisticas.confiabilidade.necessitamRevisao} chamada(s) necessitam revisão (frequência de quem não estava vinculado à turma na data). `}
                    Os registros foram mantidos; confirmadas: {estatisticas.confiabilidade.confirmadas}.
                  </p>
                </div>
              )}

              {estatisticas && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Frequência por catequizando</CardTitle>
                    <CardDescription>Cálculo feito pelo servidor sobre toda a turma.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {estatisticas.porCatequizando.length === 0 ? (
                      <EmptyState title="Sem registros" description="Nenhuma presença registrada para esta turma." />
                    ) : (
                      <div className="overflow-x-auto rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Catequizando</TableHead>
                              <TableHead className="text-right">Presentes</TableHead>
                              <TableHead className="text-right">Ausentes</TableHead>
                              <TableHead className="text-right">Justificados</TableHead>
                              <TableHead className="text-right">Presença</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {estatisticas.porCatequizando.map((c) => (
                              <TableRow key={c.catequizandoId}>
                                <TableCell className="font-medium">{c.nome}</TableCell>
                                <TableCell className="text-right">{c.presentes}</TableCell>
                                <TableCell className="text-right">{c.ausentes}</TableCell>
                                <TableCell className="text-right">{c.justificados}</TableCell>
                                <TableCell className="text-right">
                                  <Badge variant={c.percentualPresenca >= 75 ? "secondary" : "destructive"}>{c.percentualPresenca}%</Badge>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <FrequenciaStats stats={stats} titulo="Distribuição da turma" showChart={true} />
            </TabsContent>

            <TabsContent value="registros" className="space-y-4">
              <FrequenciaFilters
                turmas={turmas}
                onFilterChange={(filters) => setFilterStatus((filters.status as StatusFiltro) || "TODOS")}
                loading={loading}
                showTurmaFilter={false}
                showStatusFilter={true}
                showDateFilter={false}
                showCatequizandoFilter={false}
              />
              <FrequenciaTable
                frequencias={frequencias.map((f) => ({ ...f, dataRegistro: f.dataRegistro ?? f.encontroData ?? "" })) as never}
                loading={loading}
                filterStatus={filterStatus}
                sortBy="catequizando"
                onEdit={(f) => {
                  const r = frequencias.find((x) => String(x.id) === String(f.id));
                  setSucesso(null);
                  setCorrigindo({
                    id: String(f.id),
                    catequizandoNome: f.catequizandoNome,
                    encontroData: r?.encontroData ?? null,
                    tema: r?.tema ?? null,
                    status: f.status,
                  });
                }}
              />
              <CorrigirFrequenciaDialog registro={corrigindo} onClose={() => setCorrigindo(null)} onSalvar={corrigir} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </DashboardShell>
  );
}

export default AnalisarFrequenciaPage;
