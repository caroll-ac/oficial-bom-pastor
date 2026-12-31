import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Images, ImageOff, Phone, Search } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, moeda, type ParceiroPublico } from "@/lib/portal";
import { LogoParceiro } from "./PortalParceiros";

type Ordem = "nome" | "menor" | "maior";

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export default function PortalParceiroDetalhe() {
  const { id = "" } = useParams();
  const buscar = useCallback(() => getPublico<ParceiroPublico>(`/parceiros/${encodeURIComponent(id)}`), [id]);
  const { dados: p, erro, carregando } = useCarregar(buscar);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("nome");

  const produtos = useMemo(() => {
    const termo = semAcento(busca.trim());
    return [...(p?.produtos ?? [])]
      .filter((x) => !termo || semAcento(`${x.nome} ${x.descricao ?? ""}`).includes(termo))
      .sort((a, b) =>
        ordem === "menor" ? a.precoCentavos - b.precoCentavos : ordem === "maior" ? b.precoCentavos - a.precoCentavos : a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
      );
  }, [p, busca, ordem]);

  return (
    <MainLayout>
      <section className="container space-y-6 px-4 py-10 md:px-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/parceiros"><ArrowLeft className="mr-2 h-4 w-4" />Todos os parceiros</Link>
        </Button>
        {erro && <ErrorState message={erro} />}
        {carregando && <LoadingState />}
        {p && (
          <>
            <header className="overflow-hidden rounded-xl border bg-muted/40">
              {p.capaUrl && <img src={p.capaUrl} alt="" className="aspect-[3/1] max-h-72 w-full object-cover" />}
              <div className="flex flex-wrap items-start gap-5 p-5">
              <LogoParceiro nome={p.nome} url={p.logoUrl} tamanho="lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <h1 className="font-display text-3xl font-semibold">{p.nome}</h1>
                {p.descricao && <p className="max-w-2xl text-muted-foreground">{p.descricao}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                  {p.contato && (
                    <Button variant="outline" size="sm" asChild={/^[\d\s()+-]{8,}$/.test(p.contato)}>
                      {/^[\d\s()+-]{8,}$/.test(p.contato) ? (
                        <a href={`tel:${p.contato.replace(/[^\d+]/g, "")}`}><Phone className="mr-2 h-4 w-4" aria-hidden />{p.contato}</a>
                      ) : (
                        <span>Contato: {p.contato}</span>
                      )}
                    </Button>
                  )}
                  {p.site && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={p.site} target="_blank" rel="noopener noreferrer">Visitar site <ExternalLink className="ml-2 h-3.5 w-3.5" aria-hidden /></a>
                    </Button>
                  )}
                </div>
              </div>
              </div>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Produtos {p.produtos?.length ? <span className="text-sm font-normal text-muted-foreground">({produtos.length})</span> : null}</h2>
              {(p.produtos?.length ?? 0) > 1 && (
                <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-[16rem_12rem]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" className="pl-9" aria-label="Buscar produtos" />
                  </div>
                  <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
                    <SelectTrigger aria-label="Ordenar produtos"><SelectValue placeholder="Ordenar" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nome">Ordem alfabética</SelectItem>
                      <SelectItem value="menor">Menor preço</SelectItem>
                      <SelectItem value="maior">Maior preço</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {!p.produtos?.length ? (
              <EmptyState title="Nenhum produto disponível" description="Este parceiro ainda não publicou produtos." />
            ) : produtos.length === 0 ? (
              <EmptyState icon={Search} title="Nenhum produto encontrado" description="Tente outro termo de busca." />
            ) : (
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {produtos.map((produto) => (
                  <li key={produto.id}>
                    <Link to={`/produtos/${produto.id}`} className="group block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
                        <div className="relative">
                          {produto.imagens[0]?.url ? (
                            <img src={produto.imagens[0].url} alt={produto.nome} className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                          ) : (
                            <div className="flex aspect-square items-center justify-center bg-muted text-muted-foreground"><ImageOff className="h-8 w-8" aria-hidden /></div>
                          )}
                          {produto.imagens.length > 1 && (
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                              <Images className="h-3 w-3" aria-hidden />{produto.imagens.length}
                            </span>
                          )}
                        </div>
                        <CardContent className="space-y-1 p-3">
                          <h3 className="line-clamp-2 font-medium leading-tight">{produto.nome}</h3>
                          <p className="font-semibold text-primary">{moeda(produto.precoCentavos)}</p>
                        </CardContent>
                      </Card>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </MainLayout>
  );
}
