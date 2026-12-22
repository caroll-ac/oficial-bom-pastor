import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, Plus, Search, Settings2 } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConteudosRota, listarConteudosAdmin, type ConteudoAdmin } from "@/lib/conteudosAdmin";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

const POR_PAGINA = 10;
const resumo = (texto: string | null) => {
  const limpo = (texto ?? "").trim();
  return limpo.length > 100 ? `${limpo.slice(0, 100)}…` : limpo || "—";
};

export default function AdministrarConteudos() {
  const rota = useConteudosRota();
  const location = useLocation();
  const criado = (location.state as { criado?: { id: string; titulo: string } } | null)?.criado;
  const [conteudos, setConteudos] = useState<ConteudoAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    let active = true;
    listarConteudosAdmin()
      .then((lista) => active && setConteudos(lista))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return conteudos;
    return conteudos.filter((c) => [c.titulo, c.descricao ?? "", ...c.liberacoes.map((l) => l.nome), ...(c.automaticos ?? []).map((l) => l.nome)].some((v) => v.toLowerCase().includes(termo)));
  }, [conteudos, busca]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = filtrados.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);
  const novo = <Button asChild><Link to={`${rota}/novo`}><Plus /> Novo conteúdo</Link></Button>;

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Conteúdos catequéticos" description="Consulte os conteúdos, cadastre novos e gerencie materiais e liberações para catequistas.">
    {criado && <SuccessState message={`Conteúdo “${criado.titulo}” cadastrado com sucesso.`} action={<Button asChild size="sm" variant="outline"><Link to={`${rota}/${criado.id}`}><Settings2 /> Gerenciar conteúdo</Link></Button>} />}
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando conteúdos..." /> : !error && <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input className="pl-9" type="search" placeholder="Buscar por título, descrição ou catequista" aria-label="Buscar conteúdos" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} />
        </div>
        {novo}
      </div>

      {conteudos.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nenhum conteúdo cadastrado" description="Cadastre o primeiro conteúdo para liberá-lo aos catequistas." action={novo} />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Search} title="Nenhum conteúdo encontrado" description="Nenhum conteúdo corresponde à busca." action={<Button variant="outline" onClick={() => setBusca("")}>Limpar busca</Button>} />
      ) : (
        <Card><CardContent className="p-0 sm:p-2">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Título</TableHead>
                <TableHead className="hidden md:table-cell">Descrição</TableHead>
                <TableHead className="text-center">Materiais</TableHead>
                <TableHead className="hidden sm:table-cell">Catequistas autorizados</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {visiveis.map((c) => <TableRow key={c.id}>
                  <TableCell className="font-medium"><Link className="text-primary hover:underline" to={`${rota}/${c.id}`}>{c.titulo}</Link></TableCell>
                  <TableCell className="hidden md:table-cell">{resumo(c.descricao)}</TableCell>
                  <TableCell className="text-center">{c.materiais ? c.materiais.length : "—"}</TableCell>
                  <TableCell className="hidden sm:table-cell">{[c.liberacoes.map((l) => l.nome).join(", "), c.automaticos?.length ? `${c.automaticos.length} por etapa` : ""].filter(Boolean).join(" + ") || "Ninguém"}</TableCell>
                  <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`${rota}/${c.id}`} aria-label={`Gerenciar conteúdo ${c.titulo}`}><Settings2 /> <span className="hidden sm:inline">Gerenciar</span></Link></Button></TableCell>
                </TableRow>)}
              </TableBody>
            </Table>
          </div>
        </CardContent></Card>
      )}

      {filtrados.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{filtrados.length} conteúdo(s)</span>
        {totalPaginas > 1 && <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={paginaAtual === 1} onClick={() => setPagina(paginaAtual - 1)}>Anterior</Button>
          <span>Página {paginaAtual} de {totalPaginas}</span>
          <Button size="sm" variant="outline" disabled={paginaAtual === totalPaginas} onClick={() => setPagina(paginaAtual + 1)}>Próxima</Button>
        </div>}
      </div>}
    </>}
  </DashboardShell>;
}
