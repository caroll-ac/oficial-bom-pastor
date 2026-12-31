import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Music, Play, Search } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, type MusicaPublica } from "@/lib/portal";

const TODAS = "todas";
const SEM_TEMA = "Sem tema";

type Ordem = "titulo" | "artista";

function miniatura(m: MusicaPublica) {
  return `https://i.ytimg.com/vi/${encodeURIComponent(m.youtubeId)}/mqdefault.jpg`;
}

function comparar(ordem: Ordem) {
  return (a: MusicaPublica, b: MusicaPublica) =>
    (ordem === "titulo" ? a.titulo : a.artista).localeCompare(ordem === "titulo" ? b.titulo : b.artista, "pt-BR", { sensitivity: "base" }) ||
    a.titulo.localeCompare(b.titulo, "pt-BR", { sensitivity: "base" });
}

/** A miniatura é a única coisa carregada do YouTube na listagem; o player só abre quando a pessoa pede. */
export function MusicaCartao({ m, aoOuvir }: { m: MusicaPublica; aoOuvir: () => void }) {
  return (
    <Card className="overflow-hidden">
      <button type="button" onClick={aoOuvir} className="group relative block aspect-video w-full overflow-hidden bg-muted" aria-label={`Ouvir ${m.titulo}`}>
        <img src={miniatura(m)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/35">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
            <Play className="h-5 w-5 translate-x-0.5" aria-hidden />
          </span>
        </span>
      </button>
      <CardContent className="space-y-3 p-4">
        <div>
          <h2 className="font-semibold leading-tight">{m.titulo}</h2>
          <p className="text-sm text-muted-foreground">{m.artista}</p>
        </div>
        {(m.tema || m.etapas.length > 0) && (
          <div className="flex flex-wrap gap-1">
            {m.tema && <Badge variant="secondary">{m.tema}</Badge>}
            {m.etapas.map((e) => (
              <Badge key={e.id} variant="outline">{e.nome}</Badge>
            ))}
          </div>
        )}
        {m.descricao && <p className="line-clamp-2 text-sm text-muted-foreground">{m.descricao}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button size="sm" onClick={aoOuvir}>
            <Play className="mr-2 h-4 w-4" aria-hidden />Ouvir
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={m.youtubeUrl} target="_blank" rel="noopener noreferrer">
              YouTube <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** Player na própria página, com navegação entre as músicas da lista atual. Sem download. */
function PlayerModal({ lista, indice, aoMudar, aoFechar }: { lista: MusicaPublica[]; indice: number | null; aoMudar: (i: number) => void; aoFechar: () => void }) {
  const m = indice !== null ? lista[indice] : null;
  return (
    <Dialog open={m !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-w-3xl">
        {m && indice !== null && (
          <>
            <DialogHeader>
              <DialogTitle>{m.titulo}</DialogTitle>
              <DialogDescription>{m.artista}</DialogDescription>
            </DialogHeader>
            <div className="aspect-video w-full overflow-hidden rounded-lg border bg-black">
              <iframe
                key={m.id}
                src={`${m.embedUrl}?autoplay=1&rel=0`}
                title={`${m.titulo} - ${m.artista}`}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            {m.descricao && <p className="text-sm text-muted-foreground">{m.descricao}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={indice === 0} onClick={() => aoMudar(indice - 1)}>
                  <ChevronLeft className="mr-1 h-4 w-4" aria-hidden />Anterior
                </Button>
                <Button variant="outline" size="sm" disabled={indice >= lista.length - 1} onClick={() => aoMudar(indice + 1)}>
                  Próxima<ChevronRight className="ml-1 h-4 w-4" aria-hidden />
                </Button>
                <span className="text-xs text-muted-foreground">{indice + 1} de {lista.length}</span>
              </div>
              <Button asChild variant="ghost" size="sm">
                <a href={m.youtubeUrl} target="_blank" rel="noopener noreferrer">
                  Abrir no YouTube <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                </a>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function PortalMusicas() {
  const [etapaId, setEtapaId] = useState(TODAS);
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [tema, setTema] = useState(TODAS);
  const [ordem, setOrdem] = useState<Ordem>("titulo");
  const [agrupar, setAgrupar] = useState(false);
  const [tocando, setTocando] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const buscarEtapas = useCallback(() => getPublico<{ id: string; nome: string }[]>("/etapas"), []);
  const buscar = useCallback(() => {
    const q = new URLSearchParams();
    if (etapaId !== TODAS) q.set("etapaId", etapaId);
    if (termo) q.set("q", termo);
    const qs = q.toString();
    return getPublico<MusicaPublica[]>(`/musicas${qs ? `?${qs}` : ""}`);
  }, [etapaId, termo]);
  const etapas = useCarregar(buscarEtapas);
  const { dados, erro, carregando } = useCarregar(buscar);

  const temas = useMemo(
    () => Array.from(new Set((dados ?? []).map((m) => m.tema ?? SEM_TEMA))).sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })),
    [dados],
  );
  const temaAtivo = tema !== TODAS && temas.includes(tema) ? tema : TODAS;

  const lista = useMemo(() => {
    const filtradas = (dados ?? []).filter((m) => temaAtivo === TODAS || (m.tema ?? SEM_TEMA) === temaAtivo);
    const ordenadas = [...filtradas].sort(comparar(ordem));
    if (!agrupar) return ordenadas;
    // Agrupa por tema mantendo a ordem escolhida dentro de cada grupo; "Sem tema" por último.
    const peso = (m: MusicaPublica) => (m.tema ? 0 : 1);
    return ordenadas.sort((a, b) => peso(a) - peso(b) || (a.tema ?? "").localeCompare(b.tema ?? "", "pt-BR", { sensitivity: "base" }));
  }, [dados, temaAtivo, ordem, agrupar]);

  const grupos = useMemo(() => {
    if (!agrupar) return [{ titulo: null as string | null, itens: lista }];
    const mapa = new Map<string, MusicaPublica[]>();
    for (const m of lista) {
      const chave = m.tema ?? SEM_TEMA;
      mapa.set(chave, [...(mapa.get(chave) ?? []), m]);
    }
    return Array.from(mapa, ([titulo, itens]) => ({ titulo, itens }));
  }, [lista, agrupar]);

  const indiceTocando = tocando ? lista.findIndex((m) => m.id === tocando) : -1;
  const filtrosAtivos = etapaId !== TODAS || termo !== "" || temaAtivo !== TODAS;

  function limpar() {
    setEtapaId(TODAS);
    setBusca("");
    setTermo("");
    setTema(TODAS);
  }

  return (
    <MainLayout>
      <section className="container px-4 py-10 md:px-6">
        <header className="mb-6 max-w-2xl">
          <h1 className="font-display text-3xl font-semibold">Músicas</h1>
          <p className="mt-2 text-muted-foreground">Cantos para rezar e aprender. Os vídeos tocam no player oficial do YouTube.</p>
        </header>

        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem_12rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por título, artista ou tema" className="pl-9" aria-label="Buscar músicas" />
          </div>
          <Select value={etapaId} onValueChange={setEtapaId}>
            <SelectTrigger aria-label="Filtrar por etapa"><SelectValue placeholder="Etapa" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas as etapas</SelectItem>
              {(etapas.dados ?? []).map((e) => (
                <SelectItem key={e.id} value={e.id}>{e.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
            <SelectTrigger aria-label="Ordenar músicas"><SelectValue placeholder="Ordenar" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="titulo">Ordenar por título</SelectItem>
              <SelectItem value="artista">Ordenar por artista</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {temas.length > 1 && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrar por tema">
            {[TODAS, ...temas].map((t) => (
              <Button key={t} type="button" size="sm" variant={temaAtivo === t ? "default" : "outline"} className="h-8 rounded-full" aria-pressed={temaAtivo === t} onClick={() => setTema(t)}>
                {t === TODAS ? "Todos os temas" : t}
              </Button>
            ))}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox checked={agrupar} onCheckedChange={(v) => setAgrupar(v === true)} aria-label="Agrupar por tema" />
            Agrupar por tema
          </label>
          <div className="flex items-center gap-3 text-muted-foreground">
            {dados && <span>{lista.length} {lista.length === 1 ? "música" : "músicas"}</span>}
            {filtrosAtivos && (
              <Button variant="link" size="sm" className="h-auto p-0" onClick={limpar}>Limpar filtros</Button>
            )}
          </div>
        </div>

        {erro && <ErrorState message={erro} />}
        {carregando ? (
          <LoadingState label="Carregando músicas..." />
        ) : (
          dados &&
          (lista.length === 0 ? (
            <EmptyState icon={Music} title="Nenhuma música encontrada" description="Ajuste a busca ou os filtros, ou volte mais tarde." />
          ) : (
            <div className="space-y-8">
              {grupos.map((g) => (
                <div key={g.titulo ?? "todas"}>
                  {g.titulo && <h2 className="mb-3 font-display text-xl font-semibold">{g.titulo}</h2>}
                  <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {g.itens.map((m) => (
                      <li key={m.id}><MusicaCartao m={m} aoOuvir={() => setTocando(m.id)} /></li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))
        )}
      </section>
      <PlayerModal lista={lista} indice={indiceTocando >= 0 ? indiceTocando : null} aoMudar={(i) => setTocando(lista[i]?.id ?? null)} aoFechar={() => setTocando(null)} />
    </MainLayout>
  );
}
