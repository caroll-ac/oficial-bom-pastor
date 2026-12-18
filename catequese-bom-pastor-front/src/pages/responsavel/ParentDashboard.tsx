import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Child = { id: string; nome: string; turma: string | null; matricula: { status: string; etapa: string } | null };
type Renewal = { id: string; catequizandoId: string; ano: number; status: string };
const status: Record<string, string> = { PENDING: "Em análise", APPROVED: "Aprovada", REJECTED: "Rejeitada" };

export default function ParentDashboard() {
  const [children, setChildren] = useState<Child[]>([]);
  const [renewals, setRenewals] = useState<Renewal[]>([]);
  const [unread, setUnread] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [messageError, setMessageError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await api.get(`${API_ROUTES.renovacoes}/me`);
        if (!response.ok) throw new Error("Não foi possível carregar os dados da família.");
        const result: { catequizandos: Child[]; renovacoes: Renewal[] } = await response.json();
        if (active) { setChildren(result.catequizandos); setRenewals(result.renovacoes); }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally {
        if (active) setLoading(false);
      }
    }
    async function loadUnread() {
      try {
        const response = await api.get(`${API_ROUTES.comunicacao}/unread-count`);
        if (!response.ok) throw new Error("Não foi possível consultar mensagens não lidas.");
        const data: { total: number } = await response.json();
        if (active) setUnread(data.total);
      } catch (err) {
        if (active) setMessageError(err instanceof Error ? err.message : "Falha de conexão.");
      }
    }
    void load();
    void loadUnread();
    return () => { active = false; };
  }, []);

  return <DashboardShell items={PARENT_NAV_ITEMS} title="Área do responsável" description="Acompanhe sua família na catequese.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {messageError && <p role="alert" className="text-destructive">{messageError}</p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Card><CardHeader><CardTitle>Meus filhos</CardTitle></CardHeader><CardContent className="space-y-3">
        {loading ? <p>Carregando...</p> : !error && <p>{children.length} catequizando(s) vinculado(s).</p>}
        <Button asChild variant="outline"><Link to="/pais/filhos">Ver dados</Link></Button>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Comunicação</CardTitle></CardHeader><CardContent className="space-y-3">
        {unread !== null && <p>{unread} mensagem(ns) não lida(s).</p>}
        <Button asChild variant="outline"><Link to="/pais/comunicacao">Abrir mensagens</Link></Button>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Rematrículas</CardTitle></CardHeader><CardContent className="space-y-3">
        {loading ? <p>Carregando...</p> : !error && <p>{renewals.length} solicitação(ões) registrada(s).</p>}
        <Button asChild variant="outline"><Link to="/pais/renovacao">Acompanhar</Link></Button>
      </CardContent></Card>
    </div>
    {!loading && !error && children.map((child) => {
      const recent = renewals.find((item) => item.catequizandoId === child.id);
      return <Card key={child.id}><CardHeader><CardTitle>{child.nome}</CardTitle></CardHeader><CardContent className="space-y-1">
        <p>Turma: {child.turma || "Ainda não alocado"}</p>
        <p>Matrícula: {child.matricula ? `${child.matricula.status} — ${child.matricula.etapa}` : "Não vinculada"}</p>
        {recent && <p>Rematrícula {recent.ano}: {status[recent.status] ?? recent.status}</p>}
      </CardContent></Card>;
    })}
    {!loading && !error && children.length === 0 && <p>Nenhum catequizando vinculado. Entre em contato com a secretaria.</p>}
  </DashboardShell>;
}
