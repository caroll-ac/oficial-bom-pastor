import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cross, HeartHandshake, Images, Music, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  dataBr,
  getPublico,
  moeda,
  type AlbumPublico,
  type MusicaPublica,
  type ParceiroPublico,
  type PeriodoPublico,
} from "@/lib/portal";

/** Lê o período público de matrícula. Em caso de erro, trata como fechado (nunca mostra o botão por engano). */
export function usePeriodoMatricula() {
  const [periodo, setPeriodo] = useState<PeriodoPublico | null>(null);
  useEffect(() => {
    let ativo = true;
    getPublico<PeriodoPublico>("/matricula/periodo")
      .then((p) => ativo && setPeriodo(p))
      .catch(() => ativo && setPeriodo(null));
    return () => {
      ativo = false;
    };
  }, []);
  return periodo;
}

function useLista<T>(caminho: string): T[] {
  const [lista, setLista] = useState<T[]>([]);
  useEffect(() => {
    let ativo = true;
    getPublico<T[]>(caminho)
      .then((d) => ativo && setLista(Array.isArray(d) ? d : []))
      .catch(() => ativo && setLista([]));
    return () => {
      ativo = false;
    };
  }, [caminho]);
  return lista;
}

function Secao({ id, titulo, descricao, verTodos, rotulo, children }: { id?: string; titulo: string; descricao: string; verTodos: string; rotulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="py-12 md:py-16">
      <div className="container px-4 md:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold md:text-3xl">{titulo}</h2>
            <p className="text-muted-foreground">{descricao}</p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to={verTodos}>{rotulo}</Link>
          </Button>
        </div>
        {children}
      </div>
    </section>
  );
}

export function MatriculaHomeSecao({ periodo }: { periodo: PeriodoPublico | null }) {
  if (!periodo?.aberta) return null;
  return (
    <section className="bg-primary py-12 md:py-16 dark:bg-navy-dark">
      <div className="container px-4 md:px-6">
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <h2 className="font-display text-3xl font-bold text-primary-foreground">Matrículas abertas</h2>
          <p className="text-primary-foreground/80">
            {periodo.dataEncerramento ? `Inscrições até ${dataBr(periodo.dataEncerramento, true)}.` : "Inscreva seu filho(a) na catequese e faça parte desta comunidade de fé."}
          </p>
          <Button variant="gold" size="xl" asChild>
            <Link to="/matricula"><Cross className="mr-2 h-5 w-5" aria-hidden />Realizar Matrícula</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function ParceirosDestaque() {
  const lista = useLista<ParceiroPublico>("/parceiros").filter((p) => p.destaque).slice(0, 4);
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Parceiros da Catequese" descricao="Quem apoia a nossa comunidade." verTodos="/parceiros" rotulo="Ver todos os parceiros">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {lista.map((p) => (
          <li key={p.id}>
            <Link to={`/parceiros/${p.id}`} className="flex h-full items-center gap-3 rounded-lg border bg-card p-4 transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {p.logoUrl ? <img src={p.logoUrl} alt="" className="h-12 w-12 rounded border bg-white object-contain" loading="lazy" /> : <Store className="h-8 w-8 text-muted-foreground" aria-hidden />}
              <span className="font-medium leading-tight">{p.nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

export function GaleriaPreview() {
  const lista = useLista<AlbumPublico>("/galeria").slice(0, 3);
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Galeria" descricao="Momentos da nossa comunidade." verTodos="/galeria" rotulo="Ver galeria">
      <ul className="grid gap-4 sm:grid-cols-3">
        {lista.map((a) => (
          <li key={a.id}>
            <Link to={`/galeria/${a.id}`} className="block overflow-hidden rounded-lg border bg-card transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {a.capaUrl ? <img src={a.capaUrl} alt={`Capa do álbum ${a.titulo}`} className="aspect-[4/3] w-full object-cover" loading="lazy" /> : <div className="flex aspect-[4/3] items-center justify-center bg-muted"><Images className="h-8 w-8 text-muted-foreground" aria-hidden /></div>}
              <p className="p-3 font-medium leading-tight">{a.titulo}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

export function MusicasPreview() {
  const lista = useLista<MusicaPublica>("/musicas").slice(0, 4);
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Músicas" descricao="Cantos para rezar e aprender." verTodos="/musicas" rotulo="Ver músicas">
      <ul className="grid gap-3 sm:grid-cols-2">
        {lista.map((m) => (
          <li key={m.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
            <Music className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <p className="truncate font-medium">{m.titulo}</p>
              <p className="truncate text-sm text-muted-foreground">{m.artista}</p>
            </div>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

export function DoacaoSecao() {
  const [valores, setValores] = useState<number[]>([]);
  useEffect(() => {
    let ativo = true;
    getPublico<{ disponivel: boolean; valoresSugeridos: number[] }>("/doacoes/config")
      .then((c) => ativo && setValores(c.disponivel ? c.valoresSugeridos : []))
      .catch(() => ativo && setValores([]));
    return () => {
      ativo = false;
    };
  }, []);
  return (
    <section className="bg-muted/40 py-12 md:py-16">
      <div className="container px-4 md:px-6">
        <div className="mx-auto max-w-2xl space-y-4 text-center">
          <HeartHandshake className="mx-auto h-9 w-9 text-primary" aria-hidden />
          <h2 className="font-display text-2xl font-bold md:text-3xl">Ajude nossa catequese</h2>
          <p className="text-muted-foreground">
            Sua contribuição é voluntária e ajuda a manter as atividades da catequese.
            {valores.length > 0 && ` Sugestões a partir de ${moeda(Math.min(...valores))}.`}
          </p>
          <Button size="lg" asChild>
            <Link to="/doacao">Quero contribuir</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
