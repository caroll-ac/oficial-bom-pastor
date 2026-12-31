import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, BookOpen, CheckCircle2, ClipboardList, FileText, RefreshCw, UserCog, UserPlus, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AcompanhamentoFrequencia } from "@/components/frequencia/AcompanhamentoFrequencia";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Usuario = { ativo?: boolean | null; primeiroAcesso?: boolean | null };
type Turma = { id: string; nome: string; catequistas?: unknown[]; catequizandos?: unknown[] };
type ComStatus = { status?: string };

type Dados = {
  usuarios: Usuario[] | null;
  turmas: Turma[] | null;
  matriculas: ComStatus[] | null;
  renovacoes: ComStatus[] | null;
};

// Matrículas aguardando decisão (mesmos status tratados pelo fluxo de decisão do backend)
const MATRICULA_PENDENTE = ["PENDENTE", "AGUARDANDO_COORDENADOR"];

async function carregar<T>(endpoint: string): Promise<T[] | null> {
  try {
    const response = await api.get(endpoint);
    if (!response.ok) return null;
    const data: unknown = await response.json();
    return Array.isArray(data) ? (data as T[]) : null;
  } catch {
    return null;
  }
}

const valor = (lista: unknown[] | null, calcular: (l: unknown[]) => number) => (lista ? calcular(lista) : null);

function Atalho({ to, icon, title, hint }: { to: string; icon: ReactNode; title: string; hint: string }) {
  return (
    <Link to={to} className="group flex items-start gap-3 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="mt-0.5 text-primary" aria-hidden="true">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </Link>
  );
}

function Pendencia({ to, label, total }: { to: string; label: string; total: number }) {
  return (
    <li>
      <Link to={to} className="flex items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="flex min-w-0 items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{label}</span></span>
        <span className="shrink-0 font-semibold">{total}</span>
      </Link>
    </li>
  );
}

export default function CentralAdministrativa() {
  // Mesma central para Coordenador (/coordenador): sem usuários e perfis, que são exclusivos do Administrador.
  const coord = useLocation().pathname.startsWith("/coordenador");
  const rotaTurmas = coord ? "/coordenador/turmas" : "/admin/vinculos-turmas";
  const rotaConteudos = coord ? "/coordenador/conteudos" : "/admin/conteudos";
  const rotaRenovacoes = coord ? "/coordenador/renovacoes" : "/admin/renovacoes";
  const [dados, setDados] = useState<Dados | null>(null);
  const [atualizando, setAtualizando] = useState(false);

  const load = useCallback(async () => {
    setAtualizando(true);
    const [usuarios, turmas, matriculas, renovacoes] = await Promise.all([
      coord ? Promise.resolve(null) : carregar<Usuario>("/api/administracao/usuarios"),
      carregar<Turma>("/api/administracao/turmas"),
      carregar<ComStatus>("/api/matriculas"),
      carregar<ComStatus>("/api/renovacoes"),
    ]);
    setDados({ usuarios, turmas, matriculas, renovacoes });
    setAtualizando(false);
  }, [coord]);

  useEffect(() => { void load(); }, [load]);

  const contar = (lista: ComStatus[] | null, status: string[]) => valor(lista, (l) => (l as ComStatus[]).filter((i) => i.status && status.includes(i.status)).length);

  const totalUsuarios = dados?.usuarios?.length ?? null;
  const usuariosAtivos = valor(dados?.usuarios ?? null, (l) => (l as Usuario[]).filter((u) => u.ativo !== false).length);
  const totalTurmas = dados?.turmas?.length ?? null;
  const totalMatriculas = dados?.matriculas?.length ?? null;
  const matriculasPendentes = contar(dados?.matriculas ?? null, MATRICULA_PENDENTE);
  const rematriculasPendentes = contar(dados?.renovacoes ?? null, ["PENDING"]);

  const turmasSemCatequista = valor(dados?.turmas ?? null, (l) => (l as Turma[]).filter((t) => (t.catequistas?.length ?? 0) === 0).length);
  const turmasSemCatequizandos = valor(dados?.turmas ?? null, (l) => (l as Turma[]).filter((t) => (t.catequizandos?.length ?? 0) === 0).length);
  const usuariosInativos = valor(dados?.usuarios ?? null, (l) => (l as Usuario[]).filter((u) => u.ativo === false).length);
  const aguardandoPrimeiroAcesso = valor(dados?.usuarios ?? null, (l) => (l as Usuario[]).filter((u) => u.ativo !== false && u.primeiroAcesso === true).length);

  const indisponiveis = dados ? Object.entries({ ...(coord ? {} : { usuários: dados.usuarios }), turmas: dados.turmas, matrículas: dados.matriculas, rematrículas: dados.renovacoes }).filter(([, v]) => v === null).map(([k]) => k) : [];
  const pendencias = [
    { to: "/secretaria/matriculas", label: "Matrículas aguardando decisão", total: matriculasPendentes },
    { to: rotaRenovacoes, label: "Rematrículas em análise", total: rematriculasPendentes },
    { to: rotaTurmas, label: "Turmas sem catequista vinculado", total: turmasSemCatequista },
    { to: rotaTurmas, label: "Turmas sem catequizandos", total: turmasSemCatequizandos },
    { to: "/admin/usuarios", label: "Usuários que ainda não fizeram o primeiro acesso", total: coord ? null : aguardandoPrimeiroAcesso },
  ].filter((item): item is { to: string; label: string; total: number } => (item.total ?? 0) > 0);

  const num = (n: number | null) => (n === null ? "—" : n);

  return <DashboardShell items={ADMIN_NAV_ITEMS} title={coord ? "Painel do coordenador" : "Central administrativa"} description="Acompanhe os dados reais e acesse as operações disponíveis.">
    <div className="flex justify-end">
      <Button variant="outline" size="sm" onClick={() => void load()} disabled={atualizando}>
        <RefreshCw className={atualizando ? "animate-spin" : ""} /> Atualizar
      </Button>
    </div>

    {!dados ? <LoadingState label="Carregando indicadores..." /> : <>
      {indisponiveis.length > 0 && <ErrorState message={`Não foi possível carregar: ${indisponiveis.join(", ")}. Os demais indicadores continuam corretos.`} />}

      <div className={`grid gap-4 sm:grid-cols-2 ${coord ? "xl:grid-cols-4" : "xl:grid-cols-5"}`}>
        {!coord && <StatCard label="Total de usuários" value={num(totalUsuarios)} hint={usuariosAtivos === null ? undefined : `${usuariosAtivos} ativo(s)${usuariosInativos ? ` · ${usuariosInativos} inativo(s)` : ""}`} />}
        <StatCard label="Turmas cadastradas" value={num(totalTurmas)} />
        <StatCard label="Matrículas" value={num(totalMatriculas)} />
        <StatCard label="Matrículas pendentes" value={num(matriculasPendentes)} tone={matriculasPendentes ? "warning" : "default"} />
        <StatCard label="Rematrículas pendentes" value={num(rematriculasPendentes)} tone={rematriculasPendentes ? "warning" : "default"} />
      </div>

      <AcompanhamentoFrequencia />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-lg">Ações rápidas</CardTitle><CardDescription>Atalhos para as tarefas mais comuns.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {!coord && <Atalho to="/admin/usuarios" icon={<UserCog className="h-5 w-5" />} title="Gerenciar usuários" hint="Perfis, acessos e cadastros" />}
            <Atalho to={rotaTurmas} icon={<Users className="h-5 w-5" />} title="Criar turma" hint="Cadastrar uma nova turma" />
            <Atalho to={rotaTurmas} icon={<UserPlus className="h-5 w-5" />} title="Vincular catequista" hint="Catequistas e catequizandos nas turmas" />
            <Atalho to={rotaConteudos} icon={<BookOpen className="h-5 w-5" />} title="Gerenciar conteúdos" hint="Conteúdos e liberações" />
            <Atalho to="/secretaria/matriculas" icon={<FileText className="h-5 w-5" />} title="Matrículas" hint="Acompanhar e analisar" />
            <Atalho to={rotaRenovacoes} icon={<ClipboardList className="h-5 w-5" />} title="Rematrículas" hint="Acompanhar solicitações" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">Pendências</CardTitle><CardDescription>Calculadas agora a partir dos registros existentes.</CardDescription></CardHeader>
          <CardContent>
            {pendencias.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Nenhuma pendência no momento.</p>
            ) : (
              <ul className="space-y-2">{pendencias.map((p) => <Pendencia key={p.label} {...p} />)}</ul>
            )}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">Os totais refletem os registros disponíveis agora; não representam histórico de vínculos. “Turmas cadastradas” conta todas as turmas devolvidas pelo sistema.</p>
    </>}
  </DashboardShell>;
}
