import { useCallback, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, ImageOff, ShoppingBag } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, mensagem, moeda, postPublico, type ProdutoPublico } from "@/lib/portal";

export default function PortalProduto() {
  const { id = "" } = useParams();
  const buscar = useCallback(
    async () => ({
      produto: await getPublico<ProdutoPublico>(`/produtos/${encodeURIComponent(id)}`),
      checkout: await getPublico<{ ativo: boolean }>("/pagamentos/status"),
    }),
    [id],
  );
  const { dados, erro, carregando } = useCarregar(buscar);
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroCompra, setErroCompra] = useState("");
  const [foto, setFoto] = useState(0);
  const [ampliada, setAmpliada] = useState(false);

  async function comprar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setErroCompra("");
    try {
      const r = await postPublico<{ checkoutUrl: string }>(`/produtos/${encodeURIComponent(id)}/comprar`, { nome: nome.trim(), email: email.trim() });
      window.location.assign(r.checkoutUrl);
    } catch (err) {
      setErroCompra(mensagem(err));
      setEnviando(false);
    }
  }

  const p = dados?.produto;
  const checkoutAtivo = dados?.checkout.ativo ?? false;
  const total = p?.imagens.length ?? 0;
  const fotoAtual = total ? Math.min(foto, total - 1) : 0;

  return (
    <MainLayout>
      <section className="container space-y-6 px-4 py-10 md:px-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to={p?.parceiro ? `/parceiros/${p.parceiro.id}` : "/parceiros"}><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Link>
        </Button>
        {erro && <ErrorState message={erro} />}
        {carregando && <LoadingState />}
        {p && (
          <div className="grid gap-8 md:grid-cols-2">
            <div className="space-y-3">
              <div className="relative">
                {p.imagens[fotoAtual]?.url ? (
                  <button type="button" onClick={() => setAmpliada(true)} className="block w-full cursor-zoom-in" aria-label="Ampliar imagem">
                    <img src={p.imagens[fotoAtual].url!} alt={p.nome} className="aspect-square w-full rounded-lg border object-cover" />
                  </button>
                ) : (
                  <div className="flex aspect-square items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImageOff className="h-10 w-10" aria-hidden /></div>
                )}
                {total > 1 && (
                  <>
                    <Button type="button" size="icon" variant="secondary" className="absolute left-2 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full shadow" onClick={() => setFoto((fotoAtual - 1 + total) % total)} aria-label="Imagem anterior">
                      <ChevronLeft className="h-5 w-5" aria-hidden />
                    </Button>
                    <Button type="button" size="icon" variant="secondary" className="absolute right-2 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full shadow" onClick={() => setFoto((fotoAtual + 1) % total)} aria-label="Próxima imagem">
                      <ChevronRight className="h-5 w-5" aria-hidden />
                    </Button>
                    <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">{fotoAtual + 1} / {total}</span>
                  </>
                )}
              </div>
              {total > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {p.imagens.map((img, i) => (
                    <button key={img.id} type="button" onClick={() => setFoto(i)} aria-label={`Ver imagem ${i + 1}`} aria-current={i === fotoAtual} className={`h-20 w-20 shrink-0 overflow-hidden rounded-md border-2 ${i === fotoAtual ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"}`}>
                      {img.url && <img src={img.url} alt="" className="h-full w-full object-cover" loading="lazy" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-3xl font-semibold">{p.nome}</h1>
                {p.parceiro && <p className="text-sm text-muted-foreground">Vendido por <strong>{p.parceiro.nome}</strong></p>}
              </div>
              <p className="text-3xl font-semibold text-primary">{moeda(p.precoCentavos)}</p>
              {p.descricao && <p className="whitespace-pre-line text-muted-foreground">{p.descricao}</p>}
              <div className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
                O pagamento é feito pelo Mercado Pago e o valor vai direto para o parceiro. A catequese não recebe nem retém nenhuma parte da venda.
              </div>
              <Button size="lg" onClick={() => setAberto(true)} disabled={!checkoutAtivo}>
                <ShoppingBag className="mr-2 h-4 w-4" aria-hidden />Comprar
              </Button>
              {!checkoutAtivo && <p role="status" className="text-sm text-muted-foreground">Os pagamentos online ainda não estão disponíveis. Fale diretamente com o parceiro.</p>}
            </div>
          </div>
        )}
      </section>
      <Dialog open={ampliada} onOpenChange={setAmpliada}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{p?.nome}</DialogTitle>
            <DialogDescription>{total > 1 ? `Imagem ${fotoAtual + 1} de ${total}` : "Imagem do produto"}</DialogDescription>
          </DialogHeader>
          {p?.imagens[fotoAtual]?.url && <img src={p.imagens[fotoAtual].url!} alt={p.nome} className="max-h-[70vh] w-full rounded-md object-contain" />}
          {total > 1 && (
            <div className="flex justify-between">
              <Button variant="outline" size="sm" onClick={() => setFoto((fotoAtual - 1 + total) % total)}><ChevronLeft className="mr-1 h-4 w-4" aria-hidden />Anterior</Button>
              <Button variant="outline" size="sm" onClick={() => setFoto((fotoAtual + 1) % total)}>Próxima<ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={aberto} onOpenChange={(o) => !enviando && setAberto(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finalizar compra</DialogTitle>
            <DialogDescription>Informe seus dados. Você será levado ao ambiente seguro do Mercado Pago para pagar.</DialogDescription>
          </DialogHeader>
          <form onSubmit={comprar} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="c-nome">Nome</Label>
              <Input id="c-nome" value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-email">E-mail</Label>
              <Input id="c-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={160} autoComplete="email" />
            </div>
            {erroCompra && <ErrorState message={erroCompra} />}
            <Button type="submit" disabled={enviando} className="w-full">{enviando ? "Redirecionando..." : "Ir para o pagamento"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
