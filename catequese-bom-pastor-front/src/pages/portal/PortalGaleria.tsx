import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Images } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCarregar } from "@/hooks/useCarregar";
import { CATEGORIAS, dataBr, getPublico, type AlbumPublico } from "@/lib/portal";

export default function PortalGaleria() {
  const buscar = useCallback(() => getPublico<AlbumPublico[]>("/galeria"), []);
  const { dados, erro, carregando } = useCarregar(buscar);
  const [categoria, setCategoria] = useState("");
  const albuns = useMemo(() => (dados ?? []).filter((a) => !categoria || a.categoria === categoria), [dados, categoria]);

  return (
    <MainLayout>
      <section className="container px-4 py-10 md:px-6">
        <header className="mb-6 max-w-2xl">
          <h1 className="font-display text-3xl font-semibold">Galeria</h1>
          <p className="mt-2 text-muted-foreground">Momentos da nossa comunidade, organizados por álbum.</p>
        </header>
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoria">
          <Button size="sm" variant={categoria === "" ? "default" : "outline"} onClick={() => setCategoria("")}>Todas</Button>
          {Object.entries(CATEGORIAS).map(([valor, rotulo]) => (
            <Button key={valor} size="sm" variant={categoria === valor ? "default" : "outline"} onClick={() => setCategoria(valor)}>{rotulo}</Button>
          ))}
        </div>
        {erro && <ErrorState message={erro} />}
        {carregando ? (
          <LoadingState label="Carregando álbuns..." />
        ) : (
          dados &&
          (albuns.length === 0 ? (
            <EmptyState icon={Images} title="Nenhum álbum por aqui" description="Os álbuns publicados aparecerão nesta página." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {albuns.map((a) => (
                <li key={a.id}>
                  <Link to={`/galeria/${a.id}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Card className="overflow-hidden transition-shadow hover:shadow-md">
                      {a.capaUrl ? (
                        <img src={a.capaUrl} alt={`Capa do álbum ${a.titulo}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex aspect-[4/3] items-center justify-center bg-muted"><Images className="h-8 w-8 text-muted-foreground" aria-hidden /></div>
                      )}
                      <div className="space-y-1 p-3">
                        <h2 className="font-semibold leading-tight">{a.titulo}</h2>
                        <p className="text-xs text-muted-foreground">
                          {CATEGORIAS[a.categoria] ?? a.categoria}{a.dataEvento ? ` · ${dataBr(a.dataEvento)}` : ""} · {a.totalFotos ?? 0} foto(s)
                        </p>
                      </div>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          ))
        )}
      </section>
    </MainLayout>
  );
}
