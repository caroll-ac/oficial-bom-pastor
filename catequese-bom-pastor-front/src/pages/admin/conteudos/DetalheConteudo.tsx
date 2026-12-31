import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileText, UserMinus, UserPlus } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { CONTEUDOS_ADMIN_BASE, useConteudosRota, listarConteudosAdmin, type Catequista, type ConteudoAdmin } from "@/lib/conteudosAdmin";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { SELECT_CLASS, TURMAS_ADMIN_BASE, mensagemDeErro, type Item } from "@/lib/turmasAdmin";

export default function DetalheConteudo() {
  const rota = useConteudosRota();
  const { id = "" } = useParams();
  const [conteudo, setConteudo] = useState<ConteudoAdmin | null>(null);
  const [catequistas, setCatequistas] = useState<Catequista[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [busy, setBusy] = useState(false);
  const [aba, setAba] = useState("informacoes");
  const [catequistaId, setCatequistaId] = useState("");
  const [revogar, setRevogar] = useState<Catequista | null>(null);
  const [etapasDisponiveis, setEtapasDisponiveis] = useState<Item[]>([]);
  const [etapasSelecionadas, setEtapasSelecionadas] = useState<string[]>([]);
  const [tituloMaterial, setTituloMaterial] = useState("");
  const [categoria, setCategoria] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arquivoKey, setArquivoKey] = useState(0);

  const carregar = useCallback(async () => {
    const [lista, resposta, respostaEtapas] = await Promise.all([listarConteudosAdmin(), api.get(`${CONTEUDOS_ADMIN_BASE}/catequistas`), api.get(`${TURMAS_ADMIN_BASE}/etapas`)]);
    if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível carregar os catequistas"));
    if (!respostaEtapas.ok) throw new Error(await mensagemDeErro(respostaEtapas, "Não foi possível carregar as etapas"));
    const atual = lista.find((c) => c.id === id) ?? null;
    setConteudo(atual);
    setEtapasSelecionadas((atual?.etapas ?? []).map((e) => e.id));
    setCatequistas(await resposta.json());
    setEtapasDisponiveis(await respostaEtapas.json());
  }, [id]);

  useEffect(() => {
    let active = true;
    carregar().catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [carregar]);

  async function salvar(caminho: string, corpo: object | FormData, mensagem: string, limpar: () => void) {
    if (busy) return;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api.post(`${CONTEUDOS_ADMIN_BASE}/${id}/${caminho}`, corpo);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar"));
      limpar(); setAviso(mensagem);
      try { await carregar(); } catch { setError("Alteração salva, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  async function salvarEtapas() {
    if (busy) return;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api.put(`${CONTEUDOS_ADMIN_BASE}/${id}/etapas`, { etapaIds: etapasSelecionadas });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar as etapas"));
      setAviso("Etapas atualizadas.");
      try { await carregar(); } catch { setError("Etapas salvas, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  async function confirmarRevogacao() {
    if (!revogar || busy) return;
    const alvo = revogar;
    setBusy(true); setError(""); setAviso("");
    try {
      const response = await api.delete(`${CONTEUDOS_ADMIN_BASE}/${id}/liberacoes/${alvo.id}`);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível revogar o acesso"));
      setRevogar(null); setAviso(`Acesso de ${alvo.nome} revogado.`);
      try { await carregar(); } catch { setError("Acesso revogado, mas não foi possível atualizar os dados. Recarregue a página."); }
    } catch (err) { setRevogar(null); setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  const voltar = <div><Button asChild variant="ghost" size="sm"><Link to={rota}><ArrowLeft /> Voltar para conteúdos</Link></Button></div>;
  if (loading) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Conteúdo" description="Gerenciar conteúdo">{voltar}<LoadingState label="Carregando conteúdo..." /></DashboardShell>;
  if (!conteudo) return <DashboardShell items={ADMIN_NAV_ITEMS} title="Conteúdo" description="Gerenciar conteúdo">{voltar}{error ? <ErrorState message={error} /> : <EmptyState icon={FileText} title="Conteúdo não encontrado" description="O conteúdo não existe ou foi removido." />}</DashboardShell>;

  const disponiveis = catequistas.filter((c) => !conteudo.liberacoes.some((l) => l.id === c.id));
  const materiais = conteudo.materiais ?? [];
  const automaticos = conteudo.automaticos ?? [];
  const bloqueados = conteudo.bloqueados ?? [];
  const etapasAlteradas = [...etapasSelecionadas].sort().join(",") !== (conteudo.etapas ?? []).map((e) => e.id).sort().join(",");

  return <DashboardShell items={ADMIN_NAV_ITEMS} title={conteudo.titulo} description="Gerenciar conteúdo catequético">
    {voltar}
    {error && <ErrorState message={error} />}
    {aviso && <SuccessState message={aviso} />}
    <div className="grid gap-4 sm:grid-cols-2">
      <StatCard label="Materiais" value={materiais.length} />
      <StatCard label="Catequistas autorizados" value={conteudo.liberacoes.length + automaticos.length} hint={automaticos.length ? `${automaticos.length} por etapa` : undefined} />
    </div>
    <Tabs value={aba} onValueChange={setAba}>
      <TabsList className="h-auto flex-wrap justify-start">
        <TabsTrigger value="informacoes">Informações</TabsTrigger>
        <TabsTrigger value="materiais">Materiais ({materiais.length})</TabsTrigger>
        <TabsTrigger value="etapas">Etapas ({(conteudo.etapas ?? []).length})</TabsTrigger>
        <TabsTrigger value="catequistas">Catequistas ({conteudo.liberacoes.length + automaticos.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="informacoes" className="mt-4"><Card>
        <CardHeader><CardTitle className="text-lg">Informações</CardTitle><CardDescription>Somente consulta: a edição de título e descrição ainda não é suportada pelo sistema.</CardDescription></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div><p className="text-muted-foreground">Título</p><p className="font-medium">{conteudo.titulo}</p></div>
          <div><p className="text-muted-foreground">Descrição</p><p className="whitespace-pre-line">{conteudo.descricao?.trim() || "—"}</p></div>
        </CardContent>
      </Card></TabsContent>

      <TabsContent value="materiais" className="mt-4 space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-lg">Materiais do conteúdo</CardTitle><CardDescription>Os catequistas autorizados consultam os arquivos na área deles.</CardDescription></CardHeader>
          <CardContent>
            {materiais.length === 0 ? <EmptyState icon={FileText} title="Nenhum material adicionado" description="Envie um arquivo no formulário abaixo." /> : (
              <div className="overflow-x-auto"><Table>
                <TableHeader><TableRow><TableHead>Título</TableHead><TableHead>Categoria</TableHead></TableRow></TableHeader>
                <TableBody>{materiais.map((m) => <TableRow key={m.id}><TableCell className="font-medium">{m.titulo}</TableCell><TableCell>{m.categoria || "—"}</TableCell></TableRow>)}</TableBody>
              </Table></div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Adicionar material de apoio</CardTitle><CardDescription>PDF, JPG, PNG ou WEBP, até 5 MB.</CardDescription></CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event: FormEvent) => {
              event.preventDefault();
              if (!arquivo) { setError("Selecione um arquivo."); return; }
              const form = new FormData(); form.append("titulo", tituloMaterial.trim()); form.append("categoria", categoria); form.append("arquivo", arquivo);
              void salvar("materiais", form, "Material enviado.", () => { setTituloMaterial(""); setCategoria(""); setArquivo(null); setArquivoKey((k) => k + 1); });
            }}>
              <div className="space-y-2"><Label htmlFor="material-titulo">Título *</Label><Input id="material-titulo" required maxLength={200} value={tituloMaterial} onChange={(e) => setTituloMaterial(e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="material-categoria">Categoria</Label><Input id="material-categoria" maxLength={100} value={categoria} onChange={(e) => setCategoria(e.target.value)} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="material-arquivo">Arquivo *</Label><Input key={arquivoKey} id="material-arquivo" required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
              <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Enviando..." : "Enviar material"}</Button></div>
            </form>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="etapas" className="mt-4"><Card>
        <CardHeader><CardTitle className="text-lg">Disponibilização automática por etapa</CardTitle><CardDescription>Catequistas com turma ativa nas etapas marcadas recebem este conteúdo automaticamente. Sem etapa marcada, só há liberação individual. Para um encontro, a etapa da turma precisa estar marcada (ou o catequista ter liberação individual).</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {etapasDisponiveis.length === 0 ? <EmptyState icon={FileText} title="Nenhuma etapa cadastrada" description="Cadastre etapas para usar a liberação automática." /> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {etapasDisponiveis.map((etapa) => <label key={etapa.id} className="flex items-center gap-2 rounded-md border p-3 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={etapasSelecionadas.includes(etapa.id)} onChange={(e) => setEtapasSelecionadas((atual) => e.target.checked ? [...atual, etapa.id] : atual.filter((x) => x !== etapa.id))} />
                {etapa.nome}
              </label>)}
            </div>
          )}
          <Button disabled={busy || !etapasAlteradas} onClick={() => void salvarEtapas()}>{busy ? "Salvando..." : "Salvar etapas"}</Button>
        </CardContent>
      </Card></TabsContent>

      <TabsContent value="catequistas" className="mt-4 space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-lg">Liberação individual</CardTitle></CardHeader>
          <CardContent>
            {conteudo.liberacoes.length === 0 ? <EmptyState icon={UserPlus} title="Nenhuma liberação individual" description="O acesso pode vir da liberação automática por etapa, quando configurada." /> : (
              <div className="overflow-x-auto"><Table>
                <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                <TableBody>{conteudo.liberacoes.map((l) => <TableRow key={l.id}><TableCell className="font-medium">{l.nome}</TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="outline" disabled={busy} onClick={() => setRevogar(l)} aria-label={`Revogar acesso de ${l.nome}`}><UserMinus /> Revogar acesso</Button></TableCell></TableRow>)}</TableBody>
              </Table></div>
            )}
          </CardContent>
        </Card>
        {automaticos.length > 0 && <Card>
          <CardHeader><CardTitle className="text-lg">Acesso automático por etapa</CardTitle><CardDescription>Calculado pelas turmas ativas de cada catequista. Bloquear cria uma restrição individual que prevalece sobre a etapa.</CardDescription></CardHeader>
          <CardContent><div className="overflow-x-auto"><Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Etapas</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>{automaticos.map((a) => <TableRow key={a.id}><TableCell className="font-medium">{a.nome}</TableCell><TableCell>{a.etapas.join(", ")}</TableCell>
              <TableCell className="text-right"><Button size="sm" variant="outline" disabled={busy} onClick={() => setRevogar({ id: a.id, nome: a.nome })} aria-label={`Bloquear acesso de ${a.nome}`}><UserMinus /> Bloquear</Button></TableCell></TableRow>)}</TableBody>
          </Table></div></CardContent>
        </Card>}
        {bloqueados.length > 0 && <Card>
          <CardHeader><CardTitle className="text-lg">Acesso revogado</CardTitle><CardDescription>Sem acesso individual nem automático. Liberar restaura o acesso.</CardDescription></CardHeader>
          <CardContent><div className="overflow-x-auto"><Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>{bloqueados.map((b) => <TableRow key={b.id}><TableCell className="font-medium">{b.nome}</TableCell>
              <TableCell className="text-right"><Button size="sm" variant="outline" disabled={busy} onClick={() => void salvar("liberacoes", { catequistaId: b.id }, `Acesso de ${b.nome} restaurado.`, () => undefined)} aria-label={`Liberar ${b.nome}`}><UserPlus /> Liberar</Button></TableCell></TableRow>)}</TableBody>
          </Table></div></CardContent>
        </Card>}
        <Card>
          <CardHeader><CardTitle className="text-lg">Liberar para catequista</CardTitle><CardDescription>Catequistas com acesso revogado podem ser liberados novamente.</CardDescription></CardHeader>
          <CardContent>
            <form className="flex flex-wrap items-end gap-3" onSubmit={(event: FormEvent) => { event.preventDefault(); void salvar("liberacoes", { catequistaId }, "Conteúdo liberado.", () => setCatequistaId("")); }}>
              <div className="min-w-[14rem] flex-1 space-y-2"><Label htmlFor="liberar-catequista">Catequista *</Label>
                <select id="liberar-catequista" required className={SELECT_CLASS} value={catequistaId} onChange={(e) => setCatequistaId(e.target.value)}>
                  <option value="">Selecione</option>{disponiveis.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                {disponiveis.length === 0 && <p className="text-xs text-muted-foreground">Todos os catequistas já foram autorizados.</p>}
              </div>
              <Button type="submit" disabled={busy || disponiveis.length === 0}><UserPlus /> Liberar</Button>
            </form>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
    <Dialog open={revogar !== null} onOpenChange={(aberto) => { if (!aberto && !busy) setRevogar(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Revogar acesso ao conteúdo?</DialogTitle>
          <DialogDescription>{revogar?.nome} não poderá mais ver este conteúdo nem criar novos encontros com ele. Encontros e registros já existentes são preservados.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setRevogar(null)}>Cancelar</Button>
          <Button variant="destructive" disabled={busy} onClick={() => void confirmarRevogacao()}>{busy ? "Revogando..." : "Revogar acesso"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </DashboardShell>;
}
