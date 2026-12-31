import { useCallback } from "react";
import { Link } from "react-router-dom";
import { Plus, Store } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoGet } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

type ParceiroGestao = { id: string; nome: string; ativo: boolean; destaque: boolean; mpConectado: boolean; _count: { produtos: number; vendas: number } };

export default function ParceirosLista() {
  const buscar = useCallback(() => gestaoGet<ParceiroGestao[]>("/parceiros"), []);
  const { dados, erro, carregando } = useCarregar(buscar);
  return (
    <GestaoShell title="Parceiros" description="Cadastre e gerencie os parceiros da catequese." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      <div className="flex justify-end">
        <Button asChild><Link to={`${BASE}/parceiros/novo`}><Plus className="mr-2 h-4 w-4" />Novo parceiro</Link></Button>
      </div>
      {erro && <ErrorState message={erro} />}
      {carregando ? (
        <LoadingState />
      ) : (
        dados &&
        (dados.length === 0 ? (
          <EmptyState icon={Store} title="Nenhum parceiro cadastrado" description="Cadastre o primeiro parceiro para começar." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Parceiro</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Mercado Pago</TableHead>
                <TableHead className="text-right">Produtos</TableHead>
                <TableHead className="text-right">Vendas</TableHead>
                <TableHead><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.nome}</TableCell>
                  <TableCell className="space-x-1">
                    <Badge variant={p.ativo ? "default" : "secondary"}>{p.ativo ? "Ativo" : "Inativo"}</Badge>
                    {p.destaque && <Badge variant="outline">Destaque</Badge>}
                  </TableCell>
                  <TableCell><Badge variant={p.mpConectado ? "default" : "outline"}>{p.mpConectado ? "Conectado" : "Não conectado"}</Badge></TableCell>
                  <TableCell className="text-right">{p._count.produtos}</TableCell>
                  <TableCell className="text-right">{p._count.vendas}</TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link to={`${BASE}/parceiros/${p.id}`}>Gerenciar</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ))
      )}
    </GestaoShell>
  );
}
