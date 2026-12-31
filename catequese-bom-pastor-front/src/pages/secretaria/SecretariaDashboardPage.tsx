import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, FileSearch, MessageCircle, RefreshCw, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { contarNaoLidas } from "@/lib/comunicacao";

type FilaMatricula = { protocolo: string; catequizando: string; dataSolicitacao: string | null; status: string; situacao: "AGUARDANDO_PARECER" | "PENDENCIA_DOCUMENTAL" | null };
type FilaRenovacao = { id: string; ano: number; criadoEm: string; catequizando: string; responsavel: string };
type Painel = {
  matriculas: { aguardandoParecer: number; pendenciaDocumental: number; aguardandoCoordenador: number; fila: FilaMatricula[] };
  renovacoes: { pendentes: number; fila: FilaRenovacao[] };
};

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

function Indicador({ titulo, valor, hint, to, destaque }: { titulo: string; valor: number; hint: string; to: string; destaque?: boolean }) {
  return (
    <Link to={to} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${titulo}: ${valor}. Abrir listagem`}>
      <Card className="h-full transition-colors hover:bg-muted/50">
        <CardContent className="p-4">
          <p className="text-sm text-muted-foreground">{titulo}</p>
          <p className={`mt-1 text-2xl font-bold ${destaque && valor > 0 ? "text-amber-700" : ""}`}>{valor}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function SecretariaDashboardPage() {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [naoLidas, setNaoLidas] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const r = await api.get("/api/secretaria/painel");
      if (!r.ok) throw new Error(r.status === 403 ? "Você não tem permissão para ver este painel." : `Não foi possível carregar o painel (${r.status}).`);
      setPainel(await r.json());
      setNaoLidas(await contarNaoLidas());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar o painel.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const m = painel?.matriculas;
  const r = painel?.renovacoes;

  return (
    <DashboardShell title="Painel da Secretaria" description="O que exige a sua ação em matrículas e rematrículas.">
      {erro && (
        <div className="space-y-2">
          <ErrorState message={erro} />
          <Button size="sm" variant="outline" onClick={() => void carregar()}><RefreshCw className="mr-1 h-4 w-4" aria-hidden /> Tentar novamente</Button>
        </div>
      )}
      {carregando ? (
        <LoadingState label="Carregando painel..." />
      ) : (
        painel && m && r && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Indicador titulo="Matrículas aguardando parecer" valor={m.aguardandoParecer} hint="Sem análise da Secretaria" to="/secretaria/matriculas?filtro=aguardando-parecer" destaque />
              <Indicador titulo="Pendência documental" valor={m.pendenciaDocumental} hint="Documentação a regularizar" to="/secretaria/matriculas?filtro=pendencia" destaque />
              <Indicador titulo="Rematrículas em acompanhamento" valor={r.pendentes} hint="Aguardando decisão" to="/secretaria/renovacoes?filtro=pendentes" destaque />
              <Indicador titulo="Aguardando o Coordenador" valor={m.aguardandoCoordenador} hint="Matrículas para decisão" to="/secretaria/matriculas?filtro=coordenador" />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm"><Link to="/secretaria/catequizandos"><Users className="mr-1 h-4 w-4" aria-hidden /> Consultar catequizandos</Link></Button>
              <Button asChild variant="outline" size="sm"><Link to="/secretaria/matriculas"><ClipboardList className="mr-1 h-4 w-4" aria-hidden /> Analisar matrículas</Link></Button>
              <Button asChild variant="outline" size="sm"><Link to="/secretaria/renovacoes"><FileSearch className="mr-1 h-4 w-4" aria-hidden /> Consultar rematrículas</Link></Button>
              <Button asChild variant={naoLidas ? "default" : "outline"} size="sm">
                <Link to="/comunicacao">
                  <MessageCircle className="mr-1 h-4 w-4" aria-hidden /> Comunicação
                  {naoLidas ? <Badge variant="secondary" className="ml-2">{naoLidas}</Badge> : null}
                </Link>
              </Button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Matrículas que precisam de atenção</CardTitle>
                </CardHeader>
                <CardContent>
                  {m.fila.length === 0 ? (
                    <EmptyState icon={ClipboardList} title="Nenhuma matrícula pendente" description="Não há matrículas aguardando parecer ou com pendência documental." />
                  ) : (
                    <ul className="divide-y">
                      {m.fila.map((i) => (
                        <li key={i.protocolo} className="flex flex-wrap items-center gap-2 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{i.catequizando}</p>
                            <p className="truncate text-xs text-muted-foreground">Protocolo {i.protocolo} · {data(i.dataSolicitacao)}</p>
                          </div>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${i.situacao === "PENDENCIA_DOCUMENTAL" ? "bg-amber-100 text-amber-800" : "bg-gray-100 text-gray-800"}`}>
                            {i.situacao === "PENDENCIA_DOCUMENTAL" ? "Pendência documental" : "Aguardando parecer"}
                          </span>
                          <Button size="sm" asChild><Link to={`/secretaria/matriculas?protocolo=${encodeURIComponent(i.protocolo)}`}>Analisar</Link></Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {m.aguardandoParecer + m.pendenciaDocumental > m.fila.length && (
                    <Button variant="link" size="sm" asChild className="mt-1 px-0"><Link to="/secretaria/matriculas?filtro=aguardando-parecer">Ver todas</Link></Button>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Rematrículas pendentes</CardTitle>
                </CardHeader>
                <CardContent>
                  {r.fila.length === 0 ? (
                    <EmptyState icon={FileSearch} title="Nenhuma rematrícula pendente" description="Não há solicitações de rematrícula aguardando acompanhamento." />
                  ) : (
                    <ul className="divide-y">
                      {r.fila.map((i) => (
                        <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{i.catequizando}</p>
                            <p className="truncate text-xs text-muted-foreground">Responsável: {i.responsavel} · {data(i.criadoEm)}</p>
                          </div>
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-800">Aguardando decisão</span>
                          <Button size="sm" variant="outline" asChild><Link to={`/secretaria/renovacoes?id=${i.id}`}>Visualizar</Link></Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {r.pendentes > r.fila.length && (
                    <Button variant="link" size="sm" asChild className="mt-1 px-0"><Link to="/secretaria/renovacoes?filtro=pendentes">Ver todas ({r.pendentes})</Link></Button>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )
      )}
    </DashboardShell>
  );
}
