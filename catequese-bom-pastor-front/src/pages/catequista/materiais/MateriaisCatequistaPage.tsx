import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, ExternalLink, FileText, Loader2, Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { BASE_AREA } from "../minhas-turmas/tipos";

type Material = { id: string; titulo: string; categoria: string | null; arquivoRegistrado: boolean };
type Conteudo = { id: string; titulo: string; descricao: string | null; materiais: Material[] };
type Estado = { carregando: boolean; url?: string; erro?: string };

export default function MateriaisCatequistaPage() {
  const [conteudos, setConteudos] = useState<Conteudo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [arquivos, setArquivos] = useState<Record<string, Estado>>({});

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const r = await api.get(`${BASE_AREA}/materiais`);
      if (!r.ok) throw new Error(`Não foi possível carregar os materiais (${r.status}).`);
      setConteudos(await r.json());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os materiais.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const consultar = async (id: string) => {
    setArquivos((a) => ({ ...a, [id]: { carregando: true } }));
    try {
      const r = await api.get(`${BASE_AREA}/materiais/${id}/arquivo`);
      if (!r.ok) throw new Error("Não foi possível consultar o arquivo.");
      const { url } = (await r.json()) as { url: string };
      setArquivos((a) => ({ ...a, [id]: { carregando: false, url } }));
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setArquivos((a) => ({ ...a, [id]: { carregando: false, erro: e instanceof Error ? e.message : "Falha ao consultar o arquivo." } }));
    }
  };

  const categorias = useMemo(
    () => Array.from(new Set(conteudos.flatMap((c) => c.materiais.map((m) => m.categoria).filter((x): x is string => !!x)))).sort(),
    [conteudos],
  );
  const totalMateriais = conteudos.reduce((n, c) => n + c.materiais.length, 0);
  const comArquivo = conteudos.reduce((n, c) => n + c.materiais.filter((m) => m.arquivoRegistrado).length, 0);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return conteudos
      .map((c) => {
        const tituloBate = !termo || c.titulo.toLowerCase().includes(termo) || (c.descricao ?? "").toLowerCase().includes(termo);
        const materiais = c.materiais.filter(
          (m) => (!categoria || m.categoria === categoria) && (tituloBate || m.titulo.toLowerCase().includes(termo)),
        );
        return { ...c, materiais, visivel: categoria ? materiais.length > 0 : tituloBate || materiais.length > 0 };
      })
      .filter((c) => c.visivel);
  }, [conteudos, busca, categoria]);

  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title="Materiais" description="Conteúdos liberados para você e seus materiais de apoio.">
      {erro && <ErrorState message={erro} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Conteúdos liberados" value={conteudos.length} />
        <StatCard label="Materiais de apoio" value={totalMateriais} />
        <StatCard label="Com arquivo disponível" value={comArquivo} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar conteúdo ou material" className="pl-9" aria-label="Buscar conteúdo ou material" />
        </div>
        {categorias.length > 0 && (
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria" className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </div>

      {carregando ? (
        <LoadingState label="Carregando materiais..." />
      ) : conteudos.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nenhum conteúdo liberado" description="Quando a coordenação liberar conteúdos para as suas turmas, eles aparecem aqui." />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Search} title="Nada encontrado" description="Tente outro termo ou limpe o filtro de categoria." />
      ) : (
        <div className="space-y-3">
          {filtrados.map((c) => (
            <Card key={c.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold">{c.titulo}</h2>
                    {c.descricao && <p className="text-sm text-muted-foreground">{c.descricao}</p>}
                  </div>
                  <Badge variant="secondary">{c.materiais.length} {c.materiais.length === 1 ? "material" : "materiais"}</Badge>
                </div>
                {c.materiais.length === 0 ? (
                  <p className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">Nenhum material de apoio registrado.</p>
                ) : (
                  <ul className="divide-y rounded-md border">
                    {c.materiais.map((m) => {
                      const est = arquivos[m.id];
                      return (
                        <li key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{m.titulo}</p>
                            {m.categoria && <p className="text-xs text-muted-foreground">{m.categoria}</p>}
                            {est?.erro && <p role="alert" className="text-xs text-destructive">{est.erro}</p>}
                          </div>
                          {m.arquivoRegistrado ? (
                            <Button size="sm" variant="outline" onClick={() => void consultar(m.id)} disabled={est?.carregando}>
                              {est?.carregando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden /> : <ExternalLink className="mr-1 h-4 w-4" aria-hidden />}
                              {est?.carregando ? "Abrindo..." : "Abrir arquivo"}
                            </Button>
                          ) : (
                            <Badge variant="outline">Sem arquivo</Badge>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
