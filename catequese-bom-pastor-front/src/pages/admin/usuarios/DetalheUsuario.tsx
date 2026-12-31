import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Mail, UserRound } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { mensagemDeErro } from "@/lib/turmasAdmin";
import { PERFIS_EQUIPE, USUARIOS_ADMIN_BASE, USUARIOS_ADMIN_ROTA, listarUsuariosAdmin, mensagemConvite, rotuloPerfil, situacaoUsuario, type PerfilEquipe, type UsuarioAdmin } from "@/lib/usuariosAdmin";

export default function DetalheUsuario() {
  const { id = "" } = useParams();
  const [usuario, setUsuario] = useState<UsuarioAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busy, setBusy] = useState(false);
  const [aba, setAba] = useState("informacoes");
  const [perfis, setPerfis] = useState<PerfilEquipe[]>([]);
  const [ativo, setAtivo] = useState(true);

  const carregar = useCallback(async () => {
    const encontrado = (await listarUsuariosAdmin()).find((u) => u.id === id) ?? null;
    setUsuario(encontrado);
    setAtivo(encontrado?.ativo === true);
    setPerfis(PERFIS_EQUIPE.filter((p) => encontrado?.perfis.includes(p)));
  }, [id]);

  useEffect(() => {
    let active = true;
    carregar().catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [carregar]);

  async function executar(caminho: string, metodo: "post" | "patch", corpo: object | undefined, mensagem: (r: { emailEnviado?: boolean }) => string) {
    if (busy) return;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api[metodo](`${USUARIOS_ADMIN_BASE}/${id}/${caminho}`, corpo);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar"));
      const resultado = await response.json().catch(() => ({}));
      setAviso(mensagem(resultado ?? {}));
      try { await carregar(); } catch { setError("Operação concluída, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  const voltar = <div><Button asChild variant="ghost" size="sm"><Link to={USUARIOS_ADMIN_ROTA}><ArrowLeft /> Voltar para usuários</Link></Button></div>;
  if (loading) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Usuário" description="Gerenciar usuário">{voltar}<LoadingState label="Carregando usuário..." /></DashboardShell>;
  if (!usuario) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Usuário" description="Gerenciar usuário">{voltar}{error ? <ErrorState message={error} /> : <EmptyState icon={UserRound} title="Usuário não encontrado" description="A conta não existe ou não está disponível." />}</DashboardShell>;

  const situacao = situacaoUsuario(usuario);
  const responsavel = usuario.perfis.includes("RESPONSAVEL");
  const alternar = (perfil: PerfilEquipe) => setPerfis((atuais) => atuais.includes(perfil) ? atuais.filter((p) => p !== perfil) : [...atuais, perfil]);
  const perfisAtuais = PERFIS_EQUIPE.filter((p) => usuario.perfis.includes(p));
  const perfisAlterados = [...perfis].sort().join(",") !== [...perfisAtuais].sort().join(",");

  return <DashboardShell items={ADMIN_NAV_ITEMS} title={usuario.nome} description={usuario.email}>
    {voltar}
    {error && <ErrorState message={error} />}
    {aviso && <SuccessState message={aviso} />}
    <Tabs value={aba} onValueChange={setAba}>
      <TabsList className="h-auto flex-wrap justify-start">
        <TabsTrigger value="informacoes">Informações</TabsTrigger>
        <TabsTrigger value="perfis">Perfis e permissões</TabsTrigger>
        <TabsTrigger value="acesso">Acesso</TabsTrigger>
      </TabsList>

      <TabsContent value="informacoes" className="mt-4"><Card>
        <CardHeader><CardTitle className="text-lg">Dados cadastrais</CardTitle><CardDescription>Somente consulta: a edição de dados pessoais ainda não é suportada pelo sistema.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div><p className="text-muted-foreground">Nome</p><p className="font-medium">{usuario.nome}</p></div>
          <div><p className="text-muted-foreground">E-mail</p><p className="font-medium">{usuario.email}</p></div>
          <div><p className="text-muted-foreground">Telefone</p><p className="font-medium">{usuario.telefone || "—"}</p></div>
          <div><p className="text-muted-foreground">Situação da conta</p><p className="font-medium">{situacao}</p></div>
        </CardContent>
      </Card></TabsContent>

      <TabsContent value="perfis" className="mt-4"><Card>
        <CardHeader><CardTitle className="text-lg">Perfis atribuídos</CardTitle><CardDescription>{responsavel ? "O perfil Responsável é mantido pelo fluxo de matrícula e não é alterado aqui." : "Marque os perfis de equipe desta conta."}</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1">{usuario.perfis.length ? usuario.perfis.map((p) => <Badge key={p} variant="secondary">{rotuloPerfil(p)}</Badge>) : <span className="text-sm text-muted-foreground">Nenhum perfil atribuído.</span>}</div>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void executar("acesso", "patch", { ativo: usuario.ativo === true, perfis }, () => "Perfis atualizados."); }}>
            <fieldset className="space-y-2"><legend className="text-sm font-medium">Perfis de equipe</legend>
              <div className="grid gap-2 sm:grid-cols-2">{PERFIS_EQUIPE.map((perfil) => <label key={perfil} className="flex items-center gap-2 rounded-md border p-3 text-sm"><input type="checkbox" className="h-4 w-4" checked={perfis.includes(perfil)} onChange={() => alternar(perfil)} />{rotuloPerfil(perfil)}</label>)}</div>
            </fieldset>
            <Button type="submit" disabled={busy || !perfisAlterados}>{busy ? "Salvando..." : "Salvar perfis"}</Button>
          </form>
        </CardContent>
      </Card></TabsContent>

      <TabsContent value="acesso" className="mt-4 space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-lg">Situação do acesso</CardTitle><CardDescription>Contas inativas não conseguem entrar no sistema.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm">{usuario.primeiroAcesso ? "Primeiro acesso pendente: a senha ainda não foi criada pelo convite." : "Conta já ativada: a senha foi criada."}</p>
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void executar("acesso", "patch", { ativo, perfis: perfisAtuais }, () => "Acesso atualizado."); }}>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Conta ativa</label>
              <Button type="submit" disabled={busy || ativo === (usuario.ativo === true)}>{busy ? "Salvando..." : "Salvar acesso"}</Button>
            </form>
          </CardContent>
        </Card>
        {usuario.primeiroAcesso && usuario.ativo && <Card>
          <CardHeader><CardTitle className="text-lg">Convite de primeiro acesso</CardTitle><CardDescription>Envia novamente o e-mail para a pessoa criar a senha.</CardDescription></CardHeader>
          <CardContent><Button variant="outline" disabled={busy} onClick={() => void executar("convite", "post", undefined, mensagemConvite)}><Mail /> Reenviar convite</Button></CardContent>
        </Card>}
      </TabsContent>
    </Tabs>
  </DashboardShell>;
}
