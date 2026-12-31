import { useCallback } from "react";
import { Link } from "react-router-dom";
import { Images, Plus } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCarregar } from "@/hooks/useCarregar";
import { AUTORIZACOES, CATEGORIAS, dataBr, gestaoGet } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

type AlbumGestao = { id: string; titulo: string; categoria: string; dataEvento: string | null; status: "RASCUNHO" | "PUBLICADO"; autorizacaoImagem: string; totalFotos: number };

export default function AlbunsLista() {
  const buscar = useCallback(() => gestaoGet<AlbumGestao[]>("/albuns"), []);
  const { dados, erro, carregando } = useCarregar(buscar);
  return (
    <GestaoShell title="Galeria" description="Álbuns começam como rascunho e só ficam públicos com a autorização de uso de imagem informada." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      <div className="flex justify-end"><Button asChild><Link to={`${BASE}/galeria/novo`}><Plus className="mr-2 h-4 w-4" />Novo álbum</Link></Button></div>
      {erro && <ErrorState message={erro} />}
      {carregando ? (
        <LoadingState />
      ) : (
        dados &&
        (dados.length === 0 ? (
          <EmptyState icon={Images} title="Nenhum álbum" description="Crie um álbum e envie as fotos." />
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead>Álbum</TableHead><TableHead>Categoria</TableHead><TableHead>Data</TableHead><TableHead className="text-right">Fotos</TableHead><TableHead>Autorização</TableHead><TableHead>Situação</TableHead><TableHead><span className="sr-only">Ações</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {dados.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.titulo}</TableCell>
                  <TableCell>{CATEGORIAS[a.categoria] ?? a.categoria}</TableCell>
                  <TableCell>{dataBr(a.dataEvento)}</TableCell>
                  <TableCell className="text-right">{a.totalFotos}</TableCell>
                  <TableCell className="text-xs">{AUTORIZACOES[a.autorizacaoImagem] ?? a.autorizacaoImagem}</TableCell>
                  <TableCell><Badge variant={a.status === "PUBLICADO" ? "default" : "secondary"}>{a.status === "PUBLICADO" ? "Publicado" : "Rascunho"}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link to={`${BASE}/galeria/${a.id}`}>Gerenciar</Link></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ))
      )}
    </GestaoShell>
  );
}
