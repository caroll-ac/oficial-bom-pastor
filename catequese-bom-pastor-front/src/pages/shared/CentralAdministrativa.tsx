import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Summary = { title: string; endpoint: string; link: string };
const summaries: Summary[] = [
  { title: "Usuários", endpoint: "/api/administracao/usuarios", link: "/admin/usuarios" },
  { title: "Turmas", endpoint: "/api/administracao/turmas", link: "/admin/vinculos-turmas" },
  { title: "Matrículas", endpoint: "/api/matriculas", link: "/secretaria/matriculas" },
  { title: "Rematrículas", endpoint: "/api/renovacoes", link: "/admin/renovacoes" },
];
type Resultado = { total: number; status: Record<string, number> };

function Resumo({ summary }: { summary: Summary }) {
  const [result, setResult] = useState<Resultado | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await api.get(summary.endpoint);
        if (!response.ok) throw new Error(`Não foi possível carregar (${response.status}).`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("O servidor retornou dados inválidos.");
        const status: Record<string, number> = {};
        for (const item of data) {
          if (item && typeof item === "object" && typeof item.status === "string") status[item.status] = (status[item.status] || 0) + 1;
        }
        if (active) setResult({ total: data.length, status });
      } catch (err) { if (active) setError(err instanceof Error ? err.message : "Falha de conexão."); }
    }
    void load();
    return () => { active = false; };
  }, [summary.endpoint]);
  return <Card><CardHeader><CardTitle>{summary.title}</CardTitle></CardHeader><CardContent className="space-y-2">
    {error ? <p role="alert" className="text-destructive">{error}</p> : result ? <>
      <p>Total: {result.total}</p>
      {Object.entries(result.status).map(([status, total]) => <p key={status}>{status}: {total}</p>)}
    </> : <p role="status">Carregando...</p>}
    <Link className="text-primary underline" to={summary.link}>Abrir {summary.title.toLowerCase()}</Link>
  </CardContent></Card>;
}

export default function CentralAdministrativa() {
  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Central administrativa" description="Acompanhe os dados reais e acesse as operações disponíveis.">
    <div className="grid gap-4 sm:grid-cols-2">{summaries.map((summary) => <Resumo key={summary.endpoint} summary={summary} />)}</div>
    <p className="text-sm text-muted-foreground">Os totais refletem os registros disponíveis agora; não representam histórico de vínculos.</p>
  </DashboardShell>;
}
