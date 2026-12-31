import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Handshake, Package, Search, Star, Store } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, type ParceiroPublico } from "@/lib/portal";

const TAMANHOS = { md: "h-16 w-16", lg: "h-24 w-24", xl: "h-28 w-28" } as const;

export function LogoParceiro({ nome, url, tamanho = "md" }: { nome: string; url: string | null; tamanho?: keyof typeof TAMANHOS }) {
  const caixa = TAMANHOS[tamanho];
  return url ? (
    <img src={url} alt={`Logo de ${nome}`} className={`${caixa} rounded-2xl border bg-white object-contain p-1`} loading="lazy" />
  ) : (
    <div className={`${caixa} flex items-center justify-center rounded-2xl bg-muted text-muted-foreground`} aria-hidden>
      <Store className={tamanho === "md" ? "h-7 w-7" : "h-10 w-10"} />
    </div>
  );
}

type Ordem = "destaque" | "nome" | "produtos";

function comparar(ordem: Ordem) {
  const nome = (a: ParceiroPublico, b: ParceiroPublico) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
  if (ordem === "nome") return nome;
  if (ordem === "produtos") return (a: ParceiroPublico, b: ParceiroPublico) => (b._count?.produtos ?? 0) - (a._count?.produtos ?? 0) || nome(a, b);
  return (a: ParceiroPublico, b: ParceiroPublico) => Number(b.destaque) - Number(a.destaque) || nome(a, b);
}

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export default function PortalParceiros() {
  const buscar = useCallback(() => getPublico<ParceiroPublico[]>("/parceiros"), []);
  const { dados, erro, carregando } = useCarregar(buscar);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("destaque");

  const lista = useMemo(() => {
    const termo = semAcento(busca.trim());
    return (dados ?? [])
      .filter((p) => !termo || semAcento(`${p.nome} ${p.descricao ?? ""}`).includes(termo))
      .sort(comparar(ordem));
  }, [dados, busca, ordem]);

  return (
    <MainLayout>
      <section className="container px-4 py-10 md:px-6">
        <header className="mb-6 max-w-2xl">
          <h1 className="font-display text-3xl font-semibold">Parceiros da Catequese</h1>
          <p className="mt-2 text-muted-foreground">
            Comércios e profissionais que apoiam a nossa comunidade. A compra é feita diretamente com o parceiro.
          </p>
        </header>

        {dados && dados.length > 0 && (
          <>
            <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar parceiro" className="pl-9" aria-label="Buscar parceiros" />
              </div>
              <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
                <SelectTrigger aria-label="Ordenar parceiros"><SelectValue placeholder="Ordenar" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="destaque">Destaques primeiro</SelectItem>
                  <SelectItem value="nome">Ordem alfabética</SelectItem>
                  <SelectItem value="produtos">Mais produtos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="mb-6 flex items-center justify-between text-sm text-muted-foreground">
              <span>{lista.length} {lista.length === 1 ? "parceiro" : "parceiros"}</span>
              {busca && <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setBusca("")}>Limpar busca</Button>}
            </div>
          </>
        )}

        {erro && <ErrorState message={erro} />}
        {carregando ? (
          <LoadingState label="Carregando parceiros..." />
        ) : (
          dados &&
          (dados.length === 0 ? (
            <EmptyState icon={Handshake} title="Em breve" description="Os parceiros da catequese aparecerão aqui." />
          ) : lista.length === 0 ? (
            <EmptyState icon={Search} title="Nenhum parceiro encontrado" description="Tente outro termo de busca." />
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((p) => {
                const produtos = p._count?.produtos ?? 0;
                return (
                  <li key={p.id}>
                    <Link to={`/parceiros/${p.id}`} className="group block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Card className={`flex h-full flex-col overflow-hidden rounded-2xl transition-all duration-300 group-hover:-translate-y-1 group-hover:border-primary/40 group-hover:shadow-xl ${p.destaque ? "border-primary/30 shadow-md" : ""}`}>
                        <div className="relative aspect-[3/1] w-full overflow-hidden bg-gradient-to-br from-primary/25 via-primary/10 to-accent/20">
                          {p.capaUrl ? (
                            <>
                              <img src={p.capaUrl} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10" aria-hidden />
                            </>
                          ) : (
                            <>
                              <div className="absolute -right-6 -top-8 h-32 w-32 rounded-full bg-primary/10" aria-hidden />
                              <div className="absolute -bottom-10 left-1/3 h-24 w-24 rounded-full bg-primary/10" aria-hidden />
                            </>
                          )}
                          <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-1.5">
                            {p.novo && <Badge variant="secondary" className="bg-emerald-600 text-white shadow hover:bg-emerald-600">Parceiro novo</Badge>}
                            {p.destaque && (
                              <Badge className="gap-1 shadow">
                                <Star className="h-3 w-3 fill-current" aria-hidden />Destaque
                              </Badge>
                            )}
                          </div>
                        </div>
                        <CardContent className="relative flex flex-1 flex-col gap-3 px-5 pb-5 pt-0">
                          <div className="-mt-12 w-fit rounded-2xl bg-card p-1 shadow-lg ring-1 ring-border">
                            <LogoParceiro nome={p.nome} url={p.logoUrl} tamanho="lg" />
                          </div>
                          <div className="space-y-1.5">
                            <h2 className="font-display text-xl font-semibold leading-tight">{p.nome}</h2>
                            {p.descricao && <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{p.descricao}</p>}
                          </div>
                          <div className="mt-auto flex items-center justify-between gap-2 border-t pt-4">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                              <Package className="h-3.5 w-3.5" aria-hidden />
                              {produtos === 0 ? "Sem produtos" : `${produtos} ${produtos === 1 ? "produto" : "produtos"}`}
                            </span>
                            <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                              Ver produtos <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))
        )}
      </section>
    </MainLayout>
  );
}
