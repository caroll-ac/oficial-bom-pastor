import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { ArquivoDocumento } from "@/components/matriculas/ArquivoDocumento";

type Matricula = { id: string; catequizandoNome: string; status: string };
type Documento = {
  id: string;
  nomeArquivo: string;
  tipoDocumento: string;
  status: string;
  arquivoDisponivel: boolean;
};
type MatriculaComDocumentos = Matricula & { documentos: Documento[] };

export default function ParentDocumentos() {
  const [matriculas, setMatriculas] = useState<MatriculaComDocumentos[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await api.get(`${API_ROUTES.matriculas}/minhas`);
        if (!response.ok) throw new Error("Não foi possível carregar as matrículas.");
        const items: Matricula[] = await response.json();
        const result = await Promise.all(items.map(async (matricula) => {
          const documentsResponse = await api.get(`${API_ROUTES.matriculas}/${matricula.id}/documentos`);
          if (!documentsResponse.ok) throw new Error("Não foi possível carregar os documentos.");
          const documentos: Documento[] = await documentsResponse.json();
          return { ...matricula, documentos };
        }));
        if (active) setMatriculas(result);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <DashboardShell items={PARENT_NAV_ITEMS} title="Documentos" description="Consulte os registros das matrículas vinculadas à sua conta.">
      <p>Para consultar os documentos de rematrícula, acesse <Link className="text-primary underline" to="/pais/renovacao">Rematrícula</Link>.</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {loading ? <p role="status">Carregando documentos...</p> : !error && matriculas.length === 0 ?
        <p>Nenhuma matrícula aprovada vinculada à sua conta.</p> :
        matriculas.map((matricula) => (
          <Card key={matricula.id}>
            <CardHeader><CardTitle>{matricula.catequizandoNome}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p>Matrícula: {matricula.status}</p>
              {matricula.documentos.length === 0 ? <p>Nenhum documento registrado.</p> :
                matricula.documentos.map((documento) => (
                  <div key={documento.id} className="rounded border p-3">
                    <p className="font-medium">{documento.tipoDocumento}</p>
                    <p>{documento.nomeArquivo} — {documento.status}</p>
                    <ArquivoDocumento matriculaId={matricula.id} documentoId={documento.id} disponivel={documento.arquivoDisponivel} />
                  </div>
                ))}
            </CardContent>
          </Card>
        ))}
    </DashboardShell>
  );
}
