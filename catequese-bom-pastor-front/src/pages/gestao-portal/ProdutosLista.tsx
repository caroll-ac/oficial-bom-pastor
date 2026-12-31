import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { Package, Plus } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoGet, moeda } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

type ProdutoGestao = { id: string; nome: string; precoCentavos: number; disponivel: boolean; publicado: boolean; parceiro: { id: string; nome: string }; _count: { vendas: number } };
const TODOS = "todos";

export default function ProdutosLista() {
  const [parceiroId, setParceiroId] = useState(TODOS);
  const buscar = useCallback(
    async () => ({
      produtos: await gestaoGet<ProdutoGestao[]>(`/produtos${parceiroId !== TODOS ? `?parceiroId=${parceiroId}` : ""}`),
      parceiros: await gestaoGet<{ id: string; nome: string }[]>("/parceiros"),
    }),
    [parceiroId],
  );
  const { dados, erro, carregando } = useCarregar(buscar);
  return (
    <GestaoShell title="Produtos" description="Preço, disponibilidade, imagens e publicação dos produtos dos parceiros." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={parceiroId} onValueChange={setParceiroId}>
          <SelectTrigger className="w-64" aria-label="Filtrar por parceiro"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos os parceiros</SelectItem>
            {(dados?.parceiros ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button asChild><Link to={`${BASE}/produtos/novo`}><Plus className="mr-2 h-4 w-4" />Novo produto</Link></Button>
      </div>
      {erro && <ErrorState message={erro} />}
      {carregando ? (
        <LoadingState />
      ) : (
        dados &&
        (dados.produtos.length === 0 ? (
          <EmptyState icon={Package} title="Nenhum produto" description="Cadastre produtos para os parceiros." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead><TableHead>Parceiro</TableHead><TableHead className="text-right">Preço</TableHead><TableHead>Situação</TableHead><TableHead className="text-right">Vendas</TableHead><TableHead><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.produtos.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.nome}</TableCell>
                  <TableCell>{p.parceiro.nome}</TableCell>
                  <TableCell className="text-right">{moeda(p.precoCentavos)}</TableCell>
                  <TableCell className="space-x-1">
                    <Badge variant={p.publicado ? "default" : "secondary"}>{p.publicado ? "Publicado" : "Oculto"}</Badge>
                    {!p.disponivel && <Badge variant="outline">Indisponível</Badge>}
                  </TableCell>
                  <TableCell className="text-right">{p._count.vendas}</TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link to={`${BASE}/produtos/${p.id}`}>Gerenciar</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ))
      )}
    </GestaoShell>
  );
}
