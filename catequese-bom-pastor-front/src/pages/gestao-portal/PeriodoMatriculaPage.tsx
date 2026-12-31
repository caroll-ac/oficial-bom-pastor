import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoEnviar, gestaoGet, mensagem, type PeriodoPublico } from "@/lib/portal";
import { ConfiguracaoPeriodo } from "@/pages/public/Renovacao";
import { BASE, GestaoShell } from "./comum";

type Periodo = PeriodoPublico & { ativo: boolean };

/** ISO (UTC) -> valor de <input type="datetime-local"> no fuso do navegador. */
function paraInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const SITUACAO: Record<string, string> = {
  ABERTO: "Aberta agora",
  ENCERRADO: "Encerrada",
  AGUARDANDO_ABERTURA: "Aguardando abertura",
  NAO_CONFIGURADO: "Não configurada",
};

export default function PeriodoMatriculaPage() {
  const buscar = useCallback(() => gestaoGet<Periodo>("/matricula/periodo"), []);
  const { dados, erro, carregando, recarregar } = useCarregar(buscar);
  const [ativo, setAtivo] = useState(false);
  const [abertura, setAbertura] = useState("");
  const [encerramento, setEncerramento] = useState("");
  const [orientacoes, setOrientacoes] = useState("");
  const [mensagemFim, setMensagemFim] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    if (!dados) return;
    setAtivo(dados.ativo);
    setAbertura(paraInput(dados.dataAbertura));
    setEncerramento(paraInput(dados.dataEncerramento));
    setOrientacoes(dados.orientacoes ?? "");
    setMensagemFim(dados.mensagemEncerramento ?? "");
  }, [dados]);

  const datasInvalidas = !!abertura && !!encerramento && new Date(encerramento) < new Date(abertura);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || datasInvalidas) return;
    setSalvando(true);
    setErroSalvar("");
    setOk("");
    try {
      await gestaoEnviar("put", "/matricula/periodo", {
        ativo,
        dataAbertura: abertura ? new Date(abertura).toISOString() : null,
        dataEncerramento: encerramento ? new Date(encerramento).toISOString() : null,
        orientacoes: orientacoes.trim() || null,
        mensagemEncerramento: mensagemFim.trim() || null,
      });
      setOk("Período de matrícula salvo.");
      recarregar();
    } catch (err) {
      setErroSalvar(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <GestaoShell title="Matrícula e rematrícula" description="Defina quando a matrícula pública e a rematrícula ficam disponíveis. A consulta de matrículas e rematrículas já existentes não é afetada." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      {erro && <ErrorState message={erro} />}
      {carregando && <LoadingState />}
      {dados && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">Período <Badge variant={dados.aberta ? "default" : "secondary"}>{SITUACAO[dados.situacao]}</Badge></CardTitle>
            <CardDescription>Fora do período o servidor recusa novas matrículas, mesmo por link direto.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={salvar} className="space-y-5">
              <div className="flex items-center gap-2">
                <Checkbox id="p-ativo" checked={ativo} onCheckedChange={(c) => setAtivo(c === true)} />
                <Label htmlFor="p-ativo">Matrículas ativas (respeitando as datas abaixo)</Label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="p-ab">Abertura</Label>
                  <Input id="p-ab" type="datetime-local" value={abertura} onChange={(e) => setAbertura(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="p-en">Encerramento</Label>
                  <Input id="p-en" type="datetime-local" value={encerramento} onChange={(e) => setEncerramento(e.target.value)} aria-invalid={datasInvalidas} />
                </div>
              </div>
              {datasInvalidas && <p role="alert" className="text-sm text-destructive">O encerramento não pode ser anterior à abertura.</p>}
              <div className="space-y-2">
                <Label htmlFor="p-or">Orientações públicas (mostradas com o formulário aberto)</Label>
                <Textarea id="p-or" rows={4} maxLength={3000} value={orientacoes} onChange={(e) => setOrientacoes(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="p-msg">Mensagem de encerramento</Label>
                <Textarea id="p-msg" rows={3} maxLength={1000} value={mensagemFim} onChange={(e) => setMensagemFim(e.target.value)} placeholder="As matrículas estão encerradas. Procure a secretaria da paróquia." />
              </div>
              {erroSalvar && <ErrorState message={erroSalvar} />}
              {ok && <SuccessState message={ok} />}
              <Button type="submit" disabled={salvando || datasInvalidas}>{salvando ? "Salvando..." : "Salvar período"}</Button>
            </form>
          </CardContent>
        </Card>
      )}
      <ConfiguracaoPeriodo podeEditar />
    </GestaoShell>
  );
}
