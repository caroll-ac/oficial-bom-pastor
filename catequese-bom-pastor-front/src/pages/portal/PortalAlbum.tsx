import { useCallback, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCarregar } from "@/hooks/useCarregar";
import { CATEGORIAS, dataBr, getPublico, type AlbumPublico } from "@/lib/portal";

export default function PortalAlbum() {
  const { id = "" } = useParams();
  const buscar = useCallback(() => getPublico<AlbumPublico>(`/galeria/${encodeURIComponent(id)}`), [id]);
  const { dados: album, erro, carregando } = useCarregar(buscar);
  const [aberta, setAberta] = useState<number | null>(null);
  const fotos = album?.fotos ?? [];
  const atual = aberta !== null ? fotos[aberta] : null;

  return (
    <MainLayout>
      <section className="container space-y-6 px-4 py-10 md:px-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/galeria"><ArrowLeft className="mr-2 h-4 w-4" />Todos os álbuns</Link>
        </Button>
        {erro && <ErrorState message={erro} />}
        {carregando && <LoadingState />}
        {album && (
          <>
            <header className="space-y-1">
              <h1 className="font-display text-3xl font-semibold">{album.titulo}</h1>
              <p className="text-sm text-muted-foreground">{CATEGORIAS[album.categoria] ?? album.categoria}{album.dataEvento ? ` · ${dataBr(album.dataEvento)}` : ""}</p>
              {album.descricao && <p className="max-w-2xl text-muted-foreground">{album.descricao}</p>}
            </header>
            {fotos.length === 0 ? (
              <EmptyState title="Álbum sem fotos" description="As fotos deste álbum ainda não estão disponíveis." />
            ) : (
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                {fotos.map((f, i) => (
                  <li key={f.id}>
                    <button type="button" onClick={() => setAberta(i)} className="block w-full overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Ampliar foto ${i + 1}`}>
                      {f.url && <img src={f.url} alt={f.legenda ?? `Foto ${i + 1} do álbum ${album.titulo}`} className="aspect-square w-full object-cover transition-transform hover:scale-105" loading="lazy" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      <Dialog open={atual !== null} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="max-w-4xl">
          <DialogTitle className="sr-only">{album?.titulo}</DialogTitle>
          <DialogDescription className="sr-only">Foto ampliada</DialogDescription>
          {atual?.url && <img src={atual.url} alt={atual.legenda ?? "Foto ampliada"} className="max-h-[75vh] w-full rounded object-contain" />}
          {atual?.legenda && <p className="text-center text-sm text-muted-foreground">{atual.legenda}</p>}
          <div className="flex justify-between">
            <Button variant="outline" size="sm" disabled={aberta === 0} onClick={() => setAberta((n) => (n ?? 1) - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={aberta === fotos.length - 1} onClick={() => setAberta((n) => (n ?? 0) + 1)}>Próxima</Button>
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
