import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Child = {
  id: string; nome: string; turma: string | null; dataNascimento: string;
  endereco: string | null; telefoneEmergencia: string | null;
  matricula: { id: string; status: string; etapa: string } | null;
};
type Event = { id: string; titulo: string; descricao: string | null; dataEvento: string; local: string | null; obrigatorio: boolean | null; turma: { nome: string } | null };

export function MeusCatequizandos() {
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get(`${API_ROUTES.renovacoes}/me`).then(async (response) => {
      if (!response.ok) throw new Error("Não foi possível carregar os catequizandos.");
      const data: { catequizandos: Child[] } = await response.json();
      setChildren(data.catequizandos);
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => setLoading(false));
  }, []);
  return <DashboardShell items={PARENT_NAV_ITEMS} title="Meus catequizandos" description="Acompanhe seus catequizandos cadastrados.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {loading ? <p>Carregando...</p> : !error && children.length === 0 ? <p>Nenhum catequizando cadastrado. Entre em contato com a coordenação.</p> :
      children.map((child) => <Card key={child.id}><CardHeader><CardTitle>{child.nome}</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          <p>Turma: {child.turma || "Ainda não alocado"}</p>
          <p>Nascimento: {new Date(child.dataNascimento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</p>
          {child.endereco && <p>Endereço: {child.endereco}</p>}
          {child.telefoneEmergencia && <p>Telefone de emergência: {child.telefoneEmergencia}</p>}
          {child.matricula && <p>Matrícula: {child.matricula.status} — {child.matricula.etapa}</p>}
        </CardContent></Card>)}
    <Button asChild><Link to="/pais/renovacao">Solicitar ou acompanhar rematrícula</Link></Button>
  </DashboardShell>;
}

export function CronogramaResponsavel() {
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get(API_ROUTES.cronogramaEventos).then(async (response) => {
      if (!response.ok) throw new Error("Não foi possível carregar o cronograma.");
      const data: { eventos: Event[] } = await response.json();
      setEvents(data.eventos);
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => setLoading(false));
  }, []);
  return <DashboardShell items={PARENT_NAV_ITEMS} title="Cronograma" description="Eventos disponíveis para sua família.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {loading ? <p>Carregando...</p> : !error && events.length === 0 ? <p>Nenhum evento encontrado.</p> :
      events.map((event) => <Card key={event.id}><CardHeader><CardTitle>{event.titulo}</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          <p>{new Date(event.dataEvento).toLocaleString("pt-BR")}{event.local && ` — ${event.local}`}</p>
          <p>{event.turma ? `Turma: ${event.turma.nome}` : "Evento geral"}</p>
          {event.descricao && <p>{event.descricao}</p>}
          {event.obrigatorio && <p>Presença obrigatória</p>}
        </CardContent></Card>)}
  </DashboardShell>;
}
