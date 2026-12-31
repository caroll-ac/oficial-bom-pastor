import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

type Configuracao = {
  limitePercentual: number;
  minimoRegistros: number;
  padrao: { limitePercentual: number; minimoRegistros: number };
  personalizada: boolean;
  atualizadoEm: string | null;
  atualizadoPorNome: string | null;
};

const URL_CONFIG = "/api/configuracoes/frequencia";

/** Administrador altera; Coordenador apenas consulta (o servidor também valida). */
export default function ConfiguracaoFrequencia() {
  const { role } = useAuth();
  const edita = role === "admin";
  const [config, setConfig] = useState<Configuracao | null>(null);
  const [limite, setLimite] = useState("");
  const [minimo, setMinimo] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  const aplicar = useCallback((c: Configuracao) => {
    setConfig(c);
    setLimite(String(c.limitePercentual));
    setMinimo(String(c.minimoRegistros));
  }, []);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const response = await api.get(URL_CONFIG);
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar a configuração"));
        const corpo: Configuracao = await response.json();
        if (ativo) aplicar(corpo);
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar a configuração");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [aplicar]);

  const inteiro = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
  const erroLimite = !(inteiro(limite) >= 1 && inteiro(limite) <= 100) ? "Informe um número inteiro de 1 a 100." : "";
  const erroMinimo = !(inteiro(minimo) >= 1 && inteiro(minimo) <= 1000) ? "Informe um número inteiro positivo (até 1000)." : "";
  const alterado = config !== null && (inteiro(limite) !== config.limitePercentual || inteiro(minimo) !== config.minimoRegistros);

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (salvando || erroLimite || erroMinimo) return;
    setSalvando(true);
    setErro("");
    setSucesso("");
    try {
      const response = await api.put(URL_CONFIG, { limitePercentual: inteiro(limite), minimoRegistros: inteiro(minimo) });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar a configuração"));
      aplicar(await response.json());
      setSucesso("Configuração salva. Os alertas do Dashboard já usam os novos valores.");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar a configuração");
    } finally {
      setSalvando(false);
    }
  }

  function cancelar() {
    if (config) aplicar(config);
    setErro("");
    setSucesso("");
  }

  return (
    <DashboardShell
      title="Configurações · Frequência"
      description={edita ? "Defina as regras dos alertas de frequência." : "Regras usadas nos alertas de frequência (somente consulta)."}
    >
      <div className="max-w-2xl space-y-4">
        {sucesso && <SuccessState message={sucesso} />}
        {erro && <ErrorState message={erro} />}
        {carregando ? (
          <LoadingState label="Carregando configuração..." />
        ) : (
          config && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Alertas de frequência</CardTitle>
                <CardDescription>
                  São avisos de acompanhamento: não reprovam catequizandos, não alteram matrículas nem registros de frequência.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={salvar} noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="cfg-limite">Limite de alerta de frequência (%)</Label>
                    <Input id="cfg-limite" inputMode="numeric" value={limite} disabled={!edita || salvando} aria-invalid={Boolean(erroLimite)} onChange={(e) => setLimite(e.target.value)} />
                    <p className={`text-xs ${erroLimite ? "text-destructive" : "text-muted-foreground"}`}>
                      {erroLimite || `Alerta quando a presença fica abaixo deste valor. De 1% a 100%; padrão ${config.padrao.limitePercentual}%.`}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cfg-minimo">Mínimo de registros para gerar alerta</Label>
                    <Input id="cfg-minimo" inputMode="numeric" value={minimo} disabled={!edita || salvando} aria-invalid={Boolean(erroMinimo)} onChange={(e) => setMinimo(e.target.value)} />
                    <p className={`text-xs ${erroMinimo ? "text-destructive" : "text-muted-foreground"}`}>
                      {erroMinimo || `Com menos registros o percentual não gera alerta. Inteiro positivo; padrão ${config.padrao.minimoRegistros}.`}
                    </p>
                  </div>
                  <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
                    <p className="font-medium">Considerar apenas encontros realizados: Sim</p>
                    <p className="text-muted-foreground">
                      Regra fixa. Encontros futuros não são chamadas pendentes e encontros cancelados não contam como ausência.
                    </p>
                  </div>
                  {edita && (
                    <div className="flex gap-2">
                      <Button type="submit" disabled={salvando || !alterado || Boolean(erroLimite || erroMinimo)}>
                        {salvando ? "Salvando..." : "Salvar alterações"}
                      </Button>
                      <Button type="button" variant="outline" disabled={salvando || !alterado} onClick={cancelar}>
                        Cancelar
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {config.personalizada
                      ? `Última alteração${config.atualizadoPorNome ? ` por ${config.atualizadoPorNome}` : ""}${config.atualizadoEm ? ` em ${new Date(config.atualizadoEm).toLocaleString("pt-BR")}` : ""}.`
                      : "Usando os valores padrão: ainda não houve alteração."}
                  </p>
                </form>
              </CardContent>
            </Card>
          )
        )}
      </div>
    </DashboardShell>
  );
}
