import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchPublic } from "@/lib/api";
import { PORTAL } from "@/lib/portal";

type Estado = "carregando" | "APROVADO" | "PENDENTE" | "FALHA" | "ERRO";

/** O retorno do Mercado Pago NÃO confirma nada: o servidor consulta o pagamento e devolve o status validado. */
export default function PortalPagamentoResultado() {
  const [params] = useSearchParams();
  const origem = params.get("origem") === "doacao" ? "doacao" : "venda";
  const ref = params.get("ref") ?? "";
  const [estado, setEstado] = useState<Estado>("carregando");

  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const r = await fetchPublic(`${PORTAL}/pagamentos/${origem}/${encodeURIComponent(ref)}/verificar`, { method: "POST" });
        if (!r.ok) throw new Error();
        const { status } = (await r.json()) as { status: string };
        if (!ativo) return;
        if (status === "APROVADO") setEstado("APROVADO");
        else if (status === "REJEITADO" || status === "CANCELADO" || status === "REEMBOLSADO") setEstado("FALHA");
        else setEstado("PENDENTE");
      } catch {
        if (ativo) setEstado("ERRO");
      }
    })();
    return () => {
      ativo = false;
    };
  }, [origem, ref]);

  const doacao = origem === "doacao";
  return (
    <MainLayout>
      <section className="container max-w-lg px-4 py-16">
        <Card className="text-center">
          <CardHeader>
            {estado === "APROVADO" && <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />}
            {(estado === "PENDENTE" || estado === "carregando") && <Clock className="mx-auto h-12 w-12 text-amber-600" aria-hidden />}
            {(estado === "FALHA" || estado === "ERRO") && <XCircle className="mx-auto h-12 w-12 text-destructive" aria-hidden />}
            <CardTitle>
              {estado === "carregando" && "Confirmando pagamento..."}
              {estado === "APROVADO" && (doacao ? "Obrigado pela contribuição!" : "Pagamento confirmado")}
              {estado === "PENDENTE" && "Pagamento em análise"}
              {estado === "FALHA" && "Pagamento não concluído"}
              {estado === "ERRO" && "Não foi possível confirmar agora"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            {estado === "carregando" && <LoadingState label="Consultando o Mercado Pago..." />}
            {estado === "APROVADO" && <p>{doacao ? "Que Deus abençoe você e sua família." : "O parceiro receberá o pedido e entrará em contato."}</p>}
            {estado === "PENDENTE" && <p>O Mercado Pago ainda está processando. Você não precisa pagar de novo; a confirmação chega por e-mail.</p>}
            {estado === "FALHA" && <p>O pagamento não foi aprovado. Nenhum valor foi cobrado. Você pode tentar novamente.</p>}
            {estado === "ERRO" && <p>Tente atualizar a página em instantes. Se pagou, não pague novamente.</p>}
            <Button asChild><Link to="/">Voltar ao início</Link></Button>
          </CardContent>
        </Card>
      </section>
    </MainLayout>
  );
}
