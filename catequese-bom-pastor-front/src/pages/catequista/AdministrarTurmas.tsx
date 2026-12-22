import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus, Search, Settings2 } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { SELECT_CLASS, useTurmasRota, listarTurmasAdmin, situacaoTurma, type SituacaoTurma, type TurmaAdmin } from "@/lib/turmasAdmin";
import { Users } from "lucide-react";

const POR_PAGINA = 10;
const TODAS = "todas";
const tomSituacao: Record<SituacaoTurma, string> = {
  Completa: "border-emerald-300 bg-emerald-50 text-emerald-800",
  "Sem catequista": "border-amber-300 bg-amber-50 text-amber-800",
  "Sem catequizandos": "border-amber-300 bg-amber-50 text-amber-800",
  "Sem vínculos": "border-red-300 bg-red-50 text-red-800",
};

export default function AdministrarTurmas() {
  const rota = useTurmasRota();
  const location = useLocation();
  const criada = (location.state as { criada?: { id: string; nome: string } } | null)?.criada;
  const [turmas, setTurmas] = useState<TurmaAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [etapa, setEtapa] = useState(TODAS);
  const [ano, setAno] = useState(TODAS);
  const [situacao, setSituacao] = useState(TODAS);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    let active = true;
    listarTurmasAdmin()
      .then((lista) => active && setTurmas(lista))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const etapas = useMemo(() => [...new Set(turmas.map((t) => t.etapa.nome))].sort((a, b) => a.localeCompare(b, "pt-BR")), [turmas]);
  const anos = useMemo(() => [...new Set(turmas.map((t) => t.ano))].sort((a, b) => b - a), [turmas]);

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return turmas.filter((t) => {
      if (etapa !== TODAS && t.etapa.nome !== etapa) return false;
      if (ano !== TODAS && String(t.ano) !== ano) return false;
      if (situacao !== TODAS && situacaoTurma(t) !== situacao) return false;
      if (!termo) return true;
      return [t.nome, t.etapa.nome, t.local ?? "", ...t.catequistas.map((c) => c.nome)].some((v) => v.toLowerCase().includes(termo));
    });
  }, [turmas, busca, etapa, ano, situacao]);

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = filtradas.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);
  const filtrando = busca.trim() !== "" || etapa !== TODAS || ano !== TODAS || situacao !== TODAS;
  const mudar = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPagina(1); };

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Turmas" description="Consulte as turmas, crie novas e gerencie catequistas, catequizandos, encontros e frequência.">
    {criada && <SuccessState message={`Turma “${criada.nome}” cadastrada com sucesso.`} action={<Button asChild size="sm" variant="outline"><Link to={`${rota}/${criada.id}`}><Settings2 /> Gerenciar turma</Link></Button>} />}
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando turmas..." /> : !error && <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input className="pl-9" type="search" placeholder="Buscar por nome, etapa, local ou catequista" aria-label="Buscar turmas" value={busca} onChange={(e) => mudar(setBusca)(e.target.value)} />
        </div>
        <select className={`${SELECT_CLASS} sm:w-44`} aria-label="Filtrar por etapa" value={etapa} onChange={(e) => mudar(setEtapa)(e.target.value)}>
          <option value={TODAS}>Todas as etapas</option>{etapas.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
        <select className={`${SELECT_CLASS} sm:w-32`} aria-label="Filtrar por ano" value={ano} onChange={(e) => mudar(setAno)(e.target.value)}>
          <option value={TODAS}>Todos os anos</option>{anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className={`${SELECT_CLASS} sm:w-48`} aria-label="Filtrar por situação" value={situacao} onChange={(e) => mudar(setSituacao)(e.target.value)}>
          <option value={TODAS}>Todas as situações</option>
          {(Object.keys(tomSituacao) as SituacaoTurma[]).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button asChild><Link to={`${rota}/nova`}><Plus /> Nova turma</Link></Button>
      </div>

      {turmas.length === 0 ? (
        <EmptyState icon={Users} title="Nenhuma turma cadastrada" description="Crie a primeira turma para começar a vincular catequistas e catequizandos." action={<Button asChild><Link to={`${rota}/nova`}><Plus /> Nova turma</Link></Button>} />
      ) : filtradas.length === 0 ? (
        <EmptyState icon={Search} title="Nenhuma turma encontrada" description="Nenhuma turma corresponde à busca ou aos filtros aplicados." action={filtrando ? <Button variant="outline" onClick={() => { setBusca(""); setEtapa(TODAS); setAno(TODAS); setSituacao(TODAS); setPagina(1); }}>Limpar filtros</Button> : undefined} />
      ) : (
        <Card><CardContent className="p-0 sm:p-2">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Etapa</TableHead>
                <TableHead>Ano</TableHead>
                <TableHead className="hidden xl:table-cell">Horário</TableHead>
                <TableHead className="hidden xl:table-cell">Local</TableHead>
                <TableHead className="hidden md:table-cell">Catequistas</TableHead>
                <TableHead className="text-center">Catequizandos</TableHead>
                <TableHead className="hidden sm:table-cell">Situação</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {visiveis.map((t) => {
                  const s = situacaoTurma(t);
                  return <TableRow key={t.id}>
                    <TableCell className="font-medium"><Link className="text-primary hover:underline" to={`${rota}/${t.id}`}>{t.nome}</Link></TableCell>
                    <TableCell>{t.etapa.nome}</TableCell>
                    <TableCell>{t.ano}</TableCell>
                    <TableCell className="hidden xl:table-cell">{t.horario || "—"}</TableCell>
                    <TableCell className="hidden xl:table-cell">{t.local || "—"}</TableCell>
                    <TableCell className="hidden md:table-cell">{t.catequistas.map((c) => c.nome).join(", ") || "—"}</TableCell>
                    <TableCell className="text-center">{t.catequizandos.length}</TableCell>
                    <TableCell className="hidden sm:table-cell"><Badge variant="outline" className={tomSituacao[s]}>{s}</Badge></TableCell>
                    <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`${rota}/${t.id}`} aria-label={`Gerenciar turma ${t.nome}`}><Settings2 /> <span className="hidden sm:inline">Gerenciar</span></Link></Button></TableCell>
                  </TableRow>;
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent></Card>
      )}

      {filtradas.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{filtradas.length} turma(s){filtrando ? " encontrada(s)" : ""}</span>
        {totalPaginas > 1 && <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={paginaAtual === 1} onClick={() => setPagina(paginaAtual - 1)}>Anterior</Button>
          <span>Página {paginaAtual} de {totalPaginas}</span>
          <Button size="sm" variant="outline" disabled={paginaAtual === totalPaginas} onClick={() => setPagina(paginaAtual + 1)}>Próxima</Button>
        </div>}
      </div>}
    </>}
  </DashboardShell>;
}
