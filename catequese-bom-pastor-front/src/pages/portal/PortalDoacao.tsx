import { useCallback, useState, type FormEvent } from "react";
import { HeartHandshake } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, mensagem, moeda, postPublico, reaisParaCentavos } from "@/lib/portal";

type Config = { disponivel: boolean; finalidade: string | null; recebedor: string | null; valoresSugeridos: number[] };

export default function PortalDoacao() {
  const buscar = useCallback(() => getPublico<Config>("/doacoes/config"), []);
  const { dados, erro, carregando } = useCarregar(buscar);
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const [outro, setOutro] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [anonima, setAnonima] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState("");

  const valor = outro.trim() ? reaisParaCentavos(outro) : (escolhido ?? NaN);
  const valido = Number.isFinite(valor) && valor >= 500 && valor <= 5_000_000;

  async function doar(e: FormEvent) {
    e.preventDefault();
    if (!valido || enviando) return;
    setEnviando(true);
    setErroEnvio("");
    try {
      const r = await postPublico<{ checkoutUrl: string }>("/doacoes", { valorCentavos: valor, nome: anonima ? undefined : nome.trim() || undefined, email: email.trim() || undefined, anonima });
      window.location.assign(r.checkoutUrl);
    } catch (err) {
      setErroEnvio(mensagem(err));
      setEnviando(false);
    }
  }

  return (
    <MainLayout>
      <section className="container max-w-2xl space-y-6 px-4 py-10 md:px-6">
        <header className="space-y-2">
          <h1 className="font-display text-3xl font-semibold">Ajude nossa catequese</h1>
          <p className="text-muted-foreground">Sua contribuição é voluntária e não é condição para matrícula ou participação.</p>
        </header>
        {erro && <ErrorState message={erro} />}
        {carregando && <LoadingState />}
        {dados && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><HeartHandshake className="h-5 w-5" aria-hidden />Contribuir</CardTitle>
              <CardDescription>
                {dados.finalidade ?? "A contribuição ajuda a manter as atividades da catequese."}
                {dados.recebedor && <> Quem recebe: <strong>{dados.recebedor}</strong>.</>} O pagamento é feito pelo Mercado Pago.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!dados.disponivel ? (
                <p role="status" className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
                  As contribuições online ainda não estão disponíveis. Procure a secretaria da paróquia para contribuir.
                </p>
              ) : (
                <form onSubmit={doar} className="space-y-5">
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Valor</legend>
                    <div className="flex flex-wrap gap-2">
                      {dados.valoresSugeridos.map((v) => (
                        <Button key={v} type="button" variant={escolhido === v && !outro ? "default" : "outline"} onClick={() => { setEscolhido(v); setOutro(""); }}>{moeda(v)}</Button>
                      ))}
                    </div>
                    <Label htmlFor="d-outro" className="text-xs text-muted-foreground">Ou informe outro valor (mínimo R$ 5,00)</Label>
                    <Input id="d-outro" inputMode="decimal" placeholder="Ex.: 30,00" value={outro} onChange={(e) => setOutro(e.target.value)} />
                  </fieldset>
                  <div className="flex items-center gap-2">
                    <Checkbox id="d-anon" checked={anonima} onCheckedChange={(c) => setAnonima(c === true)} />
                    <Label htmlFor="d-anon">Contribuir de forma anônima</Label>
                  </div>
                  {!anonima && (
                    <div className="space-y-2">
                      <Label htmlFor="d-nome">Nome (opcional)</Label>
                      <Input id="d-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="name" />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="d-email">E-mail (opcional, para o comprovante do Mercado Pago)</Label>
                    <Input id="d-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} autoComplete="email" />
                  </div>
                  {erroEnvio && <ErrorState message={erroEnvio} />}
                  <Button type="submit" size="lg" disabled={!valido || enviando} className="w-full">
                    {enviando ? "Redirecionando..." : valido ? `Contribuir com ${moeda(valor)}` : "Escolha um valor"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        )}
      </section>
    </MainLayout>
  );
}
