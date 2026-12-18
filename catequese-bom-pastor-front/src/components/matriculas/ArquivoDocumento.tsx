import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";

export function ArquivoDocumento({ matriculaId, documentoId, disponivel }: {
  matriculaId: string;
  documentoId: string;
  disponivel: boolean;
}) {
  const [url, setUrl] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function obterLink() {
    setCarregando(true);
    setErro("");
    try {
      const response = await api.get(`${API_ROUTES.matriculas}/${encodeURIComponent(matriculaId)}/documentos/${encodeURIComponent(documentoId)}/arquivo`);
      if (!response.ok) throw new Error("Não foi possível acessar o arquivo. Tente novamente.");
      const body: unknown = await response.json();
      if (typeof body !== "object" || body === null || !("url" in body) || typeof body.url !== "string") {
        throw new Error("Resposta inválida ao acessar o arquivo.");
      }
      setUrl(body.url);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível acessar o arquivo.");
    } finally {
      setCarregando(false);
    }
  }

  if (!disponivel) return <p className="text-sm text-muted-foreground">Arquivo não disponível para este registro antigo.</p>;
  return (
    <div className="space-y-1">
      <Button type="button" variant="outline" size="sm" disabled={carregando} onClick={() => void obterLink()}>
        {carregando ? "Preparando..." : "Gerar link do arquivo"}
      </Button>
      {url && <a className="ml-2 text-sm text-primary underline" href={url} target="_blank" rel="noopener noreferrer">Abrir arquivo (link temporário)</a>}
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    </div>
  );
}
