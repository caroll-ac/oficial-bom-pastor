import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus, Search, Settings2, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { SELECT_CLASS } from "@/lib/turmasAdmin";
import { USUARIOS_ADMIN_ROTA, listarUsuariosAdmin, rotuloPerfil, situacaoUsuario, type UsuarioAdmin } from "@/lib/usuariosAdmin";

const POR_PAGINA = 10;
const TODOS = "todos";
const tomSituacao: Record<string, string> = {
  Ativa: "border-emerald-300 bg-emerald-50 text-emerald-800",
  "Primeiro acesso pendente": "border-amber-300 bg-amber-50 text-amber-800",
  Inativa: "border-red-300 bg-red-50 text-red-800",
};

export default function AdministrarUsuarios() {
  const location = useLocation();
  const criado = (location.state as { criado?: { id: string; nome: string; mensagem: string; enviado: boolean } } | null)?.criado;
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [perfil, setPerfil] = useState(TODOS);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    let active = true;
    listarUsuariosAdmin()
      .then((lista) => active && setUsuarios(lista))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const perfis = useMemo(() => [...new Set(usuarios.flatMap((u) => u.perfis))].sort((a, b) => rotuloPerfil(a).localeCompare(rotuloPerfil(b), "pt-BR")), [usuarios]);
  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (perfil !== TODOS && !u.perfis.includes(perfil)) return false;
      return !termo || u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo);
    });
  }, [usuarios, busca, perfil]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = filtrados.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);
  const filtrando = busca.trim() !== "" || perfil !== TODOS;
  const novo = <Button asChild><Link to={`${USUARIOS_ADMIN_ROTA}/novo`}><Plus /> Novo usuário</Link></Button>;
  const gerenciarCriado = criado && <Button asChild size="sm" variant="outline"><Link to={`${USUARIOS_ADMIN_ROTA}/${criado.id}`}><Settings2 /> Gerenciar usuário</Link></Button>;

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Usuários e perfis" description="Consulte as contas, cadastre a equipe e gerencie perfis e acessos.">
    {criado && (criado.enviado
      ? <SuccessState message={`Conta de ${criado.nome} criada. ${criado.mensagem}`} action={gerenciarCriado} />
      : <div className="space-y-2"><ErrorState message={`Conta de ${criado.nome} criada. ${criado.mensagem}`} />{gerenciarCriado}</div>)}
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando usuários..." /> : !error && <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input className="pl-9" type="search" placeholder="Buscar por nome ou e-mail" aria-label="Buscar usuários" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} />
        </div>
        <select className={`${SELECT_CLASS} sm:w-48`} aria-label="Filtrar por perfil" value={perfil} onChange={(e) => { setPerfil(e.target.value); setPagina(1); }}>
          <option value={TODOS}>Todos os perfis</option>{perfis.map((p) => <option key={p} value={p}>{rotuloPerfil(p)}</option>)}
        </select>
        {novo}
      </div>

      {usuarios.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum usuário encontrado" description="Cadastre a primeira conta da equipe." action={novo} />
      ) : filtrados.length === 0 ? (
        <EmptyState icon={Search} title="Nenhum usuário encontrado" description="Nenhum usuário corresponde à busca ou ao filtro." action={filtrando ? <Button variant="outline" onClick={() => { setBusca(""); setPerfil(TODOS); }}>Limpar filtros</Button> : undefined} />
      ) : (
        <Card><CardContent className="p-0 sm:p-2">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Nome</TableHead>
                <TableHead className="hidden sm:table-cell">E-mail</TableHead>
                <TableHead>Perfis</TableHead>
                <TableHead className="hidden md:table-cell">Situação</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {visiveis.map((u) => {
                  const situacao = situacaoUsuario(u);
                  return <TableRow key={u.id}>
                    <TableCell className="font-medium"><Link className="text-primary hover:underline" to={`${USUARIOS_ADMIN_ROTA}/${u.id}`}>{u.nome}</Link><span className="block text-xs font-normal text-muted-foreground sm:hidden">{u.email}</span></TableCell>
                    <TableCell className="hidden sm:table-cell">{u.email}</TableCell>
                    <TableCell><div className="flex flex-wrap gap-1">{u.perfis.length ? u.perfis.map((p) => <Badge key={p} variant="secondary">{rotuloPerfil(p)}</Badge>) : "—"}</div></TableCell>
                    <TableCell className="hidden md:table-cell"><Badge variant="outline" className={tomSituacao[situacao]}>{situacao}</Badge></TableCell>
                    <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to={`${USUARIOS_ADMIN_ROTA}/${u.id}`} aria-label={`Gerenciar usuário ${u.nome}`}><Settings2 /> <span className="hidden sm:inline">Gerenciar</span></Link></Button></TableCell>
                  </TableRow>;
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent></Card>
      )}

      {filtrados.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{filtrados.length} usuário(s){filtrando ? " encontrado(s)" : ""}</span>
        {totalPaginas > 1 && <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={paginaAtual === 1} onClick={() => setPagina(paginaAtual - 1)}>Anterior</Button>
          <span>Página {paginaAtual} de {totalPaginas}</span>
          <Button size="sm" variant="outline" disabled={paginaAtual === totalPaginas} onClick={() => setPagina(paginaAtual + 1)}>Próxima</Button>
        </div>}
      </div>}
    </>}
  </DashboardShell>;
}
