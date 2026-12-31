import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { useCarregar } from "@/hooks/useCarregar";
import { dataBr, gestaoEnviar, gestaoGet, mensagem, moeda, reaisParaCentavos, STATUS_PAGAMENTO } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";
import { FiltroPeriodo, type Resumo } from "./Financeiro";

type Config = { ativa: boolean; finalidade: string | null; recebedor: string | null; valoresSugeridos: number[]; contaMpConfigurada: boolean; checkoutAtivo: boolean };
type Painel = Resumo & { recentes: { id: string; doador: string; valorCentavos: number; status: string; criadoEm: string }[] };

export default function DoacoesGestao() {
  const { role } = useAuth();
  const admin = role === "admin";
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const buscar = useCallback(() => {
    const q = new URLSearchParams();
    if (de) q.set("de", de);
    if (ate) q.set("ate", ate);
    const qs = q.toString();
    return Promise.all([gestaoGet<Config>("/doacoes/configuracao"), gestaoGet<Painel>(`/financeiro/doacoes${qs ? `?${qs}` : ""}`)]);
  }, [de, ate]);
  const { dados, erro, carregando, recarregar } = useCarregar(buscar);
  const [ativa, setAtiva] = useState(false);
  const [finalidade, setFinalidade] = useState("");
  const [recebedor, setRecebedor] = useState("");
  const [valores, setValores] = useState("");
  const [token, setToken] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [ok, setOk] = useState("");

  const config = dados?.[0];
  const painel = dados?.[1];
  useEffect(() => {
    if (!config) return;
    setAtiva(config.ativa);
    setFinalidade(config.finalidade ?? "");
    setRecebedor(config.recebedor ?? "");
    setValores(config.valoresSugeridos.map((v) => (v / 100).toFixed(2).replace(".", ",")).join("; "));
  }, [config]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando) return;
    const lista = valores.split(/[;\n]/).map((v) => v.trim()).filter(Boolean).map(reaisParaCentavos);
    if (lista.some((v) => !Number.isFinite(v) || v < 500)) {
      setErroForm("Valores sugeridos: use números a partir de R$ 5,00, separados por ponto e vírgula.");
      return;
    }
    setSalvando(true);
    setErroForm("");
    setOk("");
    try {
      await gestaoEnviar("put", "/doacoes/configuracao", { ativa, finalidade: finalidade.trim(), recebedor: recebedor.trim(), valoresSugeridos: lista, ...(admin && token.trim() ? { accessToken: token.trim() } : {}) });
      setToken("");
      setOk("Configuração salva.");
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <GestaoShell title="Doações" description="Contribuições à catequese, separadas das vendas dos parceiros. Pendentes não contam como arrecadação." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      {erro && <ErrorState message={erro} />}
      {carregando && <LoadingState />}
      {config && painel && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">Configuração <Badge variant={config.contaMpConfigurada ? "default" : "outline"}>{config.contaMpConfigurada ? "Conta Mercado Pago configurada" : "Conta não configurada"}</Badge></CardTitle>
              <CardDescription>{config.checkoutAtivo ? "Pagamentos online ativos no servidor." : "Pagamentos online desativados no servidor: a página pública mostra que as doações ainda não estão disponíveis."}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={salvar} className="space-y-4">
                <div className="flex items-center gap-2"><Checkbox id="dc-ativa" checked={ativa} onCheckedChange={(c) => setAtiva(c === true)} /><Label htmlFor="dc-ativa">Receber doações online</Label></div>
                <div className="space-y-2"><Label htmlFor="dc-fin">Finalidade (texto público)</Label><Textarea id="dc-fin" rows={3} maxLength={1000} value={finalidade} onChange={(e) => setFinalidade(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="dc-rec">Quem recebe (texto público)</Label><Input id="dc-rec" maxLength={300} value={recebedor} onChange={(e) => setRecebedor(e.target.value)} placeholder="Ex.: Paróquia Bom Pastor — Catequese" /></div>
                <div className="space-y-2"><Label htmlFor="dc-val">Valores sugeridos (R$, separados por ponto e vírgula)</Label><Input id="dc-val" value={valores} onChange={(e) => setValores(e.target.value)} placeholder="10,00; 25,00; 50,00; 100,00" /></div>
                {admin ? (
                  <div className="space-y-2">
                    <Label htmlFor="dc-tok">Access token da conta Mercado Pago da catequese</Label>
                    <Input id="dc-tok" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={config.contaMpConfigurada ? "Já configurado (preencha só para trocar)" : "APP_USR-..."} />
                    <p className="text-xs text-muted-foreground">Guardado cifrado e nunca exibido novamente. Separado das contas dos parceiros.</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">A conta de recebimento é configurada pelo Administrador.</p>
                )}
                {erroForm && <ErrorState message={erroForm} />}
                {ok && <SuccessState message={ok} />}
                <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar configuração"}</Button>
              </form>
            </CardContent>
          </Card>

          <FiltroPeriodo de={de} ate={ate} setDe={setDe} setAte={setAte} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Arrecadado (confirmado)" value={moeda(painel.confirmadas.valorCentavos)} hint={`${painel.confirmadas.quantidade} doação(ões)`} tone="success" />
            <StatCard label="Pendentes" value={painel.pendentes.quantidade} hint={`${moeda(painel.pendentes.valorCentavos)} — não contam`} />
            <StatCard label="Rejeitadas/canceladas" value={painel.rejeitadasCanceladas.quantidade} tone="warning" />
            <StatCard label="Reembolsadas" value={painel.reembolsadas.quantidade} hint={moeda(painel.reembolsadas.valorCentavos)} />
          </div>
          <Card>
            <CardHeader><CardTitle>Últimas contribuições</CardTitle><CardDescription>O status vem do Mercado Pago e não pode ser alterado manualmente. Doações anônimas não mostram o nome.</CardDescription></CardHeader>
            <CardContent>
              {painel.recentes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma doação no período.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Doador</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {painel.recentes.map((d) => (
                      <TableRow key={d.id}><TableCell>{dataBr(d.criadoEm, true)}</TableCell><TableCell>{d.doador}</TableCell><TableCell className="text-right">{moeda(d.valorCentavos)}</TableCell><TableCell>{STATUS_PAGAMENTO[d.status] ?? d.status}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </GestaoShell>
  );
}
