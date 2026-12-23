import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { SELECT_CLASS, TURMAS_ADMIN_BASE, listarTurmasAdmin, mensagemDeErro, useTurmasRota, type TurmaAdmin } from "@/lib/turmasAdmin";

type TurmaDoCatequista = { id: string; nome: string; ano: number; etapa: string };
type CatequistaVinculos = { id: string; nome: string; email: string; turmas: TurmaDoCatequista[] };

/** Catequistas e suas turmas: atribuir e remover vínculos. Mesma tela para Administrador e Coordenador. */
export default function AdministrarCatequistas() {
  const rotaTurmas = useTurmasRota();
  const [catequistas, setCatequistas] = useState<CatequistaVinculos[]>([]);
  const [turmas, setTurmas] = useState<TurmaAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "sem">("todos");

  const [alvoId, setAlvoId] = useState<string | null>(null);
  const [turmaNova, setTurmaNova] = useState("");
  const [remover, setRemover] = useState<TurmaDoCatequista | null>(null);
  const [busy, setBusy] = useState(false);
  const [erroDialogo, setErroDialogo] = useState("");

  const carregar = useCallback(async () => {
    const [resposta, lista] = await Promise.all([api.get(`${TURMAS_ADMIN_BASE}/catequistas-vinculos`), listarTurmasAdmin()]);
    if (!resposta.ok) throw new Error(await mensagemDeErro(resposta, "Não foi possível carregar os catequistas."));
    setCatequistas(await resposta.json());
    setTurmas(lista);
  }, []);

  useEffect(() => {
    let ativo = true;
    carregar()
      .catch((e: unknown) => ativo && setErro(e instanceof Error ? e.message : "Falha de conexão."))
      .finally(() => ativo && setLoading(false));
    return () => { ativo = false; };
  }, [carregar]);

  const alvo = catequistas.find((c) => c.id === alvoId) ?? null;
  const semTurma = catequistas.filter((c) => c.turmas.length === 0).length;

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return catequistas
      .filter((c) => (filtro === "sem" ? c.turmas.length === 0 : true))
      .filter((c) => !termo || c.nome.toLowerCase().includes(termo) || c.email.toLowerCase().includes(termo));
  }, [catequistas, busca, filtro]);

  const turmasDisponiveis = alvo ? turmas.filter((t) => !alvo.turmas.some((x) => x.id === t.id)) : [];

  function abrir(c: CatequistaVinculos) {
    setAlvoId(c.id); setTurmaNova(""); setRemover(null); setErroDialogo("");
  }

  async function executar(acao: () => Promise<Response>, padrao: string, sucesso: string) {
    if (busy) return;
    setBusy(true); setErroDialogo("");
    try {
      const response = await acao();
      if (!response.ok) throw new Error(await mensagemDeErro(response, padrao));
      setAviso(sucesso); setTurmaNova(""); setRemover(null);
      try { await carregar(); } catch { setErro("Alteração salva, mas não foi possível atualizar a lista. Recarregue a página."); }
    } catch (e) {
      setErroDialogo(e instanceof Error ? e.message : "Falha de conexão.");
    } finally { setBusy(false); }
  }

  const atribuir = () => alvo && turmaNova && executar(
    () => api.post(`${TURMAS_ADMIN_BASE}/${turmaNova}/catequistas`, { catequistaId: alvo.id }),
    "Não foi possível atribuir a turma.", `${alvo.nome} atribuído(a) à turma ${turmas.find((t) => t.id === turmaNova)?.nome ?? ""}.`,
  );
  const confirmarRemocao = () => alvo && remover && executar(
    () => api.delete(`${TURMAS_ADMIN_BASE}/${remover.id}/catequistas/${alvo.id}`),
    "Não foi possível remover o catequista da turma.", `${alvo.nome} removido(a) da turma ${remover.nome}.`,
  );

  return (
    <DashboardShell title="Catequistas" description="Atribua catequistas às turmas ou remova-os quando necessário.">
      {aviso && <SuccessState message={aviso} />}
      {erro && <ErrorState message={erro} />}
      {loading ? <LoadingState label="Carregando catequistas..." /> : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Catequistas ativos" value={catequistas.length} />
            <StatCard label="Com turma" value={catequistas.length - semTurma} />
            <StatCard label="Sem turma" value={semTurma} tone={semTurma ? "warning" : "success"} />
          </div>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Catequistas</CardTitle>
              <CardDescription>Remover um catequista da turma não apaga encontros nem frequência já registrados.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative min-w-[14rem] flex-1">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-9" placeholder="Buscar por nome ou e-mail" aria-label="Buscar catequista" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
                {([["todos", "Todos"], ["sem", "Sem turma"]] as const).map(([valor, rotulo]) => (
                  <Button key={valor} size="sm" className="self-center" variant={filtro === valor ? "default" : "outline"} onClick={() => setFiltro(valor)}>{rotulo}</Button>
                ))}
              </div>
              {filtrados.length === 0 ? (
                <EmptyState title="Nenhum catequista encontrado" description="Ajuste a busca ou o filtro." />
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader><TableRow><TableHead>Catequista</TableHead><TableHead>Turmas</TableHead><TableHead className="text-right">Ação</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {filtrados.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell><p className="font-medium">{c.nome}</p><p className="text-xs text-muted-foreground">{c.email}</p></TableCell>
                          <TableCell>
                            {c.turmas.length === 0 ? <Badge variant="secondary">Sem turma</Badge> : (
                              <div className="flex flex-wrap gap-1">{c.turmas.map((t) => <Badge key={t.id} variant="outline">{t.nome}</Badge>)}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-right"><Button size="sm" onClick={() => abrir(c)}>Gerenciar turmas</Button></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={!!alvo} onOpenChange={(aberto) => { if (!aberto && !busy) setAlvoId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Turmas de {alvo?.nome}</DialogTitle>
            <DialogDescription>Atribua novas turmas ou remova as atuais.</DialogDescription>
          </DialogHeader>
          {erroDialogo && <ErrorState message={erroDialogo} />}
          {remover ? (
            <p className="text-sm">Confirma remover <strong>{alvo?.nome}</strong> da turma <strong>{remover.nome}</strong>? Ele(a) perde o acesso a essa turma. Encontros e frequência já registrados não são alterados.</p>
          ) : (
            <div className="space-y-4">
              {alvo && alvo.turmas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma turma atribuída.</p> : (
                <ul className="space-y-2">
                  {alvo?.turmas.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
                      <span><Link className="text-primary hover:underline" to={`${rotaTurmas}/${t.id}`}>{t.nome}</Link> <span className="text-muted-foreground">· {t.etapa} · {t.ano}</span></span>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => setRemover(t)}>Remover</Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="space-y-2 border-t pt-4">
                <Label htmlFor="turma-nova">Atribuir turma</Label>
                <select id="turma-nova" className={SELECT_CLASS} value={turmaNova} onChange={(e) => setTurmaNova(e.target.value)} disabled={busy}>
                  <option value="">{turmasDisponiveis.length ? "Selecione a turma" : "Nenhuma turma disponível"}</option>
                  {turmasDisponiveis.map((t) => <option key={t.id} value={t.id}>{t.nome} — {t.etapa.nome} ({t.ano})</option>)}
                </select>
              </div>
            </div>
          )}
          <DialogFooter>
            {remover ? (
              <>
                <Button variant="outline" disabled={busy} onClick={() => setRemover(null)}>Voltar</Button>
                <Button variant="destructive" disabled={busy} onClick={() => void confirmarRemocao()}>{busy ? "Removendo..." : "Confirmar remoção"}</Button>
              </>
            ) : (
              <>
                <Button variant="outline" disabled={busy} onClick={() => setAlvoId(null)}>Fechar</Button>
                <Button disabled={busy || !turmaNova} onClick={() => void atribuir()}>{busy ? "Salvando..." : "Atribuir"}</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
