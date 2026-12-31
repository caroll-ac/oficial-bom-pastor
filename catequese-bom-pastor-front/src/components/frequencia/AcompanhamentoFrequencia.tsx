import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

type Acompanhamento = {
  limitePercentual: number;
  minimoRegistros: number;
  catequizandosAbaixoDoLimite: {
    total: number;
    itens: { catequizandoId: string; nome: string; turmaId: string; turmaNome: string; percentualPresenca: number; registros: number }[];
  };
  chamadas: { pendentes: number; parciais: number; turmasComPendencia: number; legadas?: number; necessitamRevisao?: number };
  turmas: { turmaId: string; nome: string; pendentes: number; parciais: number; abaixoDoLimite: number; legadas?: number; necessitamRevisao?: number }[];
};

const analiseFrequenciaDaTurma = (turmaId: string) => `/coordenador/analisar-frequencia?turmaId=${encodeURIComponent(turmaId)}`;

/** Alertas de apoio à coordenação, calculados no servidor com as mesmas regras das estatísticas de frequência. */
export function AcompanhamentoFrequencia() {
  const { role } = useAuth();
  const [dados, setDados] = useState<Acompanhamento | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const response = await api.get("/api/frequencia/acompanhamento");
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar o acompanhamento de frequência"));
        const corpo: Acompanhamento = await response.json();
        if (ativo) setDados(corpo);
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar o acompanhamento de frequência");
      }
    })();
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <section aria-labelledby="titulo-acompanhamento" className="space-y-4">
      <div>
        <h2 id="titulo-acompanhamento" className="text-lg font-semibold">Acompanhamento de frequência</h2>
        <p className="text-sm text-muted-foreground">
          Alertas de apoio, não de reprovação. Encontros cancelados e futuros ficam de fora.{" "}
          <Link className="underline underline-offset-2" to={role === "admin" ? "/admin/configuracoes/frequencia" : "/coordenador/configuracoes/frequencia"}>
            {role === "admin" ? "Configurar regras" : "Ver regras de alerta"}
          </Link>
        </p>
      </div>
      {erro ? (
        <ErrorState message={erro} />
      ) : !dados ? (
        <LoadingState label="Carregando acompanhamento..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Abaixo do limite de frequência"
              value={dados.catequizandosAbaixoDoLimite.total}
              tone={dados.catequizandosAbaixoDoLimite.total ? "warning" : "success"}
              hint={`Presença abaixo de ${dados.limitePercentual}% (mín. ${dados.minimoRegistros} registros)`}
            />
            <StatCard label="Turmas com pendências" value={dados.chamadas.turmasComPendencia} tone={dados.chamadas.turmasComPendencia ? "warning" : "success"} />
            <StatCard label="Chamadas pendentes" value={dados.chamadas.pendentes} tone={dados.chamadas.pendentes ? "warning" : "success"} hint="Encontros realizados sem nenhuma frequência" />
            <StatCard label="Chamadas parciais" value={dados.chamadas.parciais} tone={dados.chamadas.parciais ? "warning" : "success"} hint="Frequência de parte da turma" />
          </div>

          {((dados.chamadas.legadas ?? 0) > 0 || (dados.chamadas.necessitamRevisao ?? 0) > 0) && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {dados.chamadas.legadas ? `${dados.chamadas.legadas} chamada(s) de histórico legado (composição da turma estimada, sem início de vínculo conhecido). ` : ""}
              {dados.chamadas.necessitamRevisao ? `${dados.chamadas.necessitamRevisao} chamada(s) necessitam revisão (frequência de quem não estava na turma na data). ` : ""}
              Abra a análise da turma para conferir.
            </p>
          )}

          {(dados.turmas.length > 0 || dados.catequizandosAbaixoDoLimite.itens.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Turmas que pedem atenção</CardTitle>
                  <CardDescription>Abra a análise de frequência da turma.</CardDescription>
                </CardHeader>
                <CardContent>
                  {dados.turmas.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma turma com pendências.</p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {dados.turmas.map((t) => (
                        <li key={t.turmaId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                          <Link className="font-medium underline-offset-2 hover:underline" to={analiseFrequenciaDaTurma(t.turmaId)}>{t.nome}</Link>
                          <span className="flex flex-wrap gap-1">
                            {t.pendentes > 0 && <Badge variant="destructive">{t.pendentes} pendente(s)</Badge>}
                            {t.parciais > 0 && <Badge variant="outline">{t.parciais} parcial(is)</Badge>}
                            {t.abaixoDoLimite > 0 && <Badge variant="secondary">{t.abaixoDoLimite} abaixo do limite</Badge>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Menor frequência</CardTitle>
                  <CardDescription>
                    {dados.catequizandosAbaixoDoLimite.total > dados.catequizandosAbaixoDoLimite.itens.length
                      ? `Os ${dados.catequizandosAbaixoDoLimite.itens.length} menores de ${dados.catequizandosAbaixoDoLimite.total}.`
                      : "Catequizandos abaixo do limite."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {dados.catequizandosAbaixoDoLimite.itens.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum catequizando abaixo do limite.</p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {dados.catequizandosAbaixoDoLimite.itens.map((c) => (
                        <li key={c.catequizandoId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                          <span>
                            <span className="font-medium">{c.nome}</span>
                            <Link className="ml-2 text-muted-foreground underline-offset-2 hover:underline" to={analiseFrequenciaDaTurma(c.turmaId)}>{c.turmaNome}</Link>
                          </span>
                          <Badge variant="destructive">{c.percentualPresenca}%</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </section>
  );
}
