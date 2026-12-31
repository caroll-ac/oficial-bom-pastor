import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { CONTEUDOS_ADMIN_BASE, useConteudosRota } from "@/lib/conteudosAdmin";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { mensagemDeErro } from "@/lib/turmasAdmin";

export default function NovoConteudo() {
  const rota = useConteudosRota();
  const navigate = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await api.post(CONTEUDOS_ADMIN_BASE, { titulo: titulo.trim(), descricao });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar o conteúdo"));
      const criado: { id: string | number } = await response.json();
      navigate(rota, { replace: true, state: { criado: { id: String(criado.id), titulo: titulo.trim() } } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
      setBusy(false);
    }
  }

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Novo conteúdo" description="Cadastre o conteúdo. Depois você poderá adicionar materiais e liberá-lo aos catequistas.">
    <div><Button asChild variant="ghost" size="sm"><Link to={rota}><ArrowLeft /> Voltar para conteúdos</Link></Button></div>
    {error && <ErrorState message={error} />}
    <Card className="max-w-2xl">
      <CardHeader><CardTitle className="text-lg">Dados do conteúdo</CardTitle><CardDescription>Campos marcados com * são obrigatórios.</CardDescription></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={enviar}>
          <div className="space-y-2"><Label htmlFor="conteudo-titulo">Título *</Label><Input id="conteudo-titulo" required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="conteudo-descricao">Descrição</Label><Textarea id="conteudo-descricao" maxLength={4000} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !titulo.trim()}>{busy ? "Salvando..." : "Salvar conteúdo"}</Button>
            <Button asChild type="button" variant="outline"><Link to={rota}>Cancelar</Link></Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </DashboardShell>;
}
