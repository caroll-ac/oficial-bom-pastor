import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { areaComunicacao, listarContatos, type Contato } from "@/lib/comunicacao";
import { API_ROUTES } from "@/lib/routes";

export default function NovaMensagem() {
  const { role } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { base, items } = areaComunicacao(pathname, role);
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [destinatario, setDestinatario] = useState("");
  const [texto, setTexto] = useState("");
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listarContatos()
      .then((lista) => active && setContatos(lista))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (!destinatario || !texto.trim() || enviando) return;
    setEnviando(true); setError("");
    try {
      const response = await api.post(`${API_ROUTES.comunicacao}/send`, { destinatarioId: destinatario, texto: texto.trim() });
      if (!response.ok) throw new Error("Não foi possível enviar a mensagem. Verifique o destinatário e tente novamente.");
      navigate(base, { replace: true, state: { enviada: true } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
      setEnviando(false);
    }
  }

  return <DashboardShell items={items} title="Nova mensagem" description="Escolha o destinatário e escreva a mensagem.">
    <div><Button asChild variant="ghost" size="sm"><Link to={base}><ArrowLeft /> Voltar para a central</Link></Button></div>
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando destinatários..." /> : (
      <Card className="max-w-2xl">
        <CardHeader><CardTitle className="text-lg">Mensagem</CardTitle><CardDescription>Você só pode escrever para os contatos autorizados da sua conta.</CardDescription></CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => void enviar(event)}>
            <div className="space-y-2"><Label htmlFor="destinatario">Destinatário *</Label>
              <Select value={destinatario} onValueChange={setDestinatario} disabled={enviando || contatos.length === 0}>
                <SelectTrigger id="destinatario"><SelectValue placeholder="Selecione um destinatário" /></SelectTrigger>
                <SelectContent>{contatos.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
              </Select>
              {!error && contatos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum destinatário disponível.</p>}
            </div>
            <div className="space-y-2"><Label htmlFor="mensagem">Mensagem *</Label>
              <Textarea id="mensagem" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={4000} required disabled={enviando} />
              <p className="text-right text-xs text-muted-foreground">{texto.length}/4000</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={enviando || !destinatario || !texto.trim()}>{enviando ? "Enviando..." : "Enviar"}</Button>
              <Button asChild type="button" variant="outline"><Link to={base}>Cancelar</Link></Button>
            </div>
          </form>
        </CardContent>
      </Card>
    )}
  </DashboardShell>;
}
