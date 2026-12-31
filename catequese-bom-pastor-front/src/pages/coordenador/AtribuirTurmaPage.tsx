import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CorrigirEtapaDialog, type AlvoCorrecaoEtapa } from "@/components/turmas/CorrigirEtapaDialog";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { SELECT_CLASS, mensagemDeErro } from "@/lib/turmasAdmin";

interface Catequizando {
  id: string;
  matriculaId?: string | null;
  nome: string;
  turmaId: string | null;
  situacao: string | null;
  etapa: { id: string; nome: string } | null;
  turma: { id: string; nome: string } | null;
}

interface Turma {
  id: string;
  nome: string;
  etapa: { id: string; nome: string };
  _count?: { catequizandos: number };
}

type FiltroTurma = "sem" | "com" | "todos";

const PAGINA = 100;

async function carregarTodos<T>(url: string, chave: string): Promise<T[]> {
  const itens: T[] = [];
  for (let offset = 0; offset < 5000; offset += PAGINA) {
    const response = await api.get(`${url}${url.includes("?") ? "&" : "?"}limit=${PAGINA}&offset=${offset}`);
    if (!response.ok) throw new Error(await mensagemDeErro(response, "Falha ao carregar os dados"));
    const corpo = await response.json();
    const lote: T[] = corpo.data?.[chave] ?? corpo[chave] ?? [];
    itens.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return itens;
}

export function AtribuirTurmaPage() {
  const { toast } = useToast();
  const [catequizandos, setCatequizandos] = useState<Catequizando[]>([]);
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [busca, setBusca] = useState("");
  const [etapaFiltro, setEtapaFiltro] = useState("");
  const [situacaoFiltro, setSituacaoFiltro] = useState("");
  const [vinculo, setVinculo] = useState<FiltroTurma>("sem");

  const [alvo, setAlvo] = useState<Catequizando | null>(null);
  const [turmaEscolhida, setTurmaEscolhida] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [corrigindo, setCorrigindo] = useState<AlvoCorrecaoEtapa | null>(null);

  const carregar = useCallback(async () => {
    try {
      setLoading(true);
      setErro(null);
      const [cats, tms] = await Promise.all([
        carregarTodos<Catequizando>("/api/catequizandos", "catequizandos"),
        carregarTodos<Turma>("/api/turmas", "turmas"),
      ]);
      setCatequizandos(cats);
      setTurmas(tms);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao carregar catequizandos e turmas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const semTurma = catequizandos.filter((c) => !c.turmaId).length;
  const etapas = useMemo(() => {
    const mapa = new Map<string, string>();
    catequizandos.forEach((c) => c.etapa && mapa.set(c.etapa.id, c.etapa.nome));
    return Array.from(mapa, ([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [catequizandos]);
  const situacoes = useMemo(
    () => Array.from(new Set(catequizandos.map((c) => c.situacao).filter((s): s is string => !!s))).sort(),
    [catequizandos],
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return catequizandos
      .filter((c) => (vinculo === "sem" ? !c.turmaId : vinculo === "com" ? !!c.turmaId : true))
      .filter((c) => !termo || c.nome.toLowerCase().includes(termo))
      .filter((c) => !etapaFiltro || c.etapa?.id === etapaFiltro)
      .filter((c) => !situacaoFiltro || c.situacao === situacaoFiltro)
      .sort((a, b) => Number(!!a.turmaId) - Number(!!b.turmaId) || a.nome.localeCompare(b.nome));
  }, [catequizandos, busca, etapaFiltro, situacaoFiltro, vinculo]);

  // Mesma regra do servidor: só turmas da etapa de referência (turma atual ou matrícula); sem etapa, todas.
  const turmasCompativeis = useMemo(() => {
    if (!alvo) return [];
    return turmas.filter((t) => t.id !== alvo.turmaId && (!alvo.etapa || t.etapa?.id === alvo.etapa.id));
  }, [alvo, turmas]);

  const abrir = (c: Catequizando) => {
    setAlvo(c);
    setTurmaEscolhida("");
    setConfirmando(false);
  };
  const fechar = () => {
    if (!salvando) setAlvo(null);
  };

  const turmaDestino = turmas.find((t) => t.id === turmaEscolhida);

  const aplicar = async () => {
    if (!alvo || !turmaDestino) return;
    try {
      setSalvando(true);
      const response = await api.put(`/api/catequizandos/${alvo.id}/turma`, { turmaId: turmaDestino.id });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Falha ao atribuir turma"));
      setCatequizandos((prev) =>
        prev.map((c) =>
          c.id === alvo.id ? { ...c, turmaId: turmaDestino.id, turma: { id: turmaDestino.id, nome: turmaDestino.nome }, etapa: c.etapa ?? turmaDestino.etapa } : c,
        ),
      );
      toast({ title: "Sucesso", description: `${alvo.nome} agora está na turma ${turmaDestino.nome}.` });
      setAlvo(null);
    } catch (e) {
      toast({ title: "Erro", description: e instanceof Error ? e.message : "Falha ao atribuir turma", variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <DashboardShell title="Atribuir turma" description="Distribua os catequizandos entre as turmas da etapa correspondente.">
      {loading ? (
        <LoadingState label="Carregando catequizandos e turmas..." />
      ) : erro ? (
        <div className="space-y-3">
          <ErrorState message={erro} />
          <Button variant="outline" onClick={() => void carregar()}>Tentar novamente</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Sem turma" value={semTurma} tone={semTurma ? "warning" : "success"} />
            <StatCard label="Com turma" value={catequizandos.length - semTurma} />
            <StatCard label="Total" value={catequizandos.length} />
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Catequizandos</CardTitle>
              <CardDescription>Quem está sem turma aparece primeiro.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-4">
                <div className="relative md:col-span-2">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-9" placeholder="Buscar por nome" aria-label="Buscar por nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
                <select className={SELECT_CLASS} aria-label="Etapa" value={etapaFiltro} onChange={(e) => setEtapaFiltro(e.target.value)}>
                  <option value="">Todas as etapas</option>
                  {etapas.map((e) => (
                    <option key={e.id} value={e.id}>{e.nome}</option>
                  ))}
                </select>
                <select className={SELECT_CLASS} aria-label="Situação" value={situacaoFiltro} onChange={(e) => setSituacaoFiltro(e.target.value)}>
                  <option value="">Todas as situações</option>
                  {situacoes.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                {([["sem", "Sem turma"], ["com", "Com turma"], ["todos", "Todos"]] as const).map(([valor, rotulo]) => (
                  <Button key={valor} size="sm" variant={vinculo === valor ? "default" : "outline"} onClick={() => setVinculo(valor)}>
                    {rotulo}
                  </Button>
                ))}
              </div>

              {filtrados.length === 0 ? (
                <EmptyState
                  title={vinculo === "sem" && !busca && !etapaFiltro && !situacaoFiltro ? "Nenhum catequizando sem turma" : "Nenhum catequizando encontrado"}
                  description="Ajuste os filtros para ver outros catequizandos."
                />
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Catequizando</TableHead>
                        <TableHead>Etapa</TableHead>
                        <TableHead>Turma atual</TableHead>
                        <TableHead className="text-right">Ação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtrados.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.nome}</TableCell>
                          <TableCell>{c.etapa ? <Badge variant="outline">{c.etapa.nome}</Badge> : "—"}</TableCell>
                          <TableCell>{c.turma ? c.turma.nome : <Badge variant="secondary">Sem turma</Badge>}</TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant={c.turmaId ? "outline" : "default"} onClick={() => abrir(c)}>
                              {c.turmaId ? "Gerenciar" : "Atribuir"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <p className="text-xs text-muted-foreground">Exibindo {filtrados.length} de {catequizandos.length}.</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={!!alvo} onOpenChange={(aberto) => !aberto && fechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{alvo?.turmaId ? "Gerenciar turma" : "Atribuir turma"}</DialogTitle>
            <DialogDescription>
              {alvo?.nome}
              {alvo?.etapa ? ` · ${alvo.etapa.nome}` : ""}
              {alvo?.turma ? ` · turma atual: ${alvo.turma.nome}` : ""}
            </DialogDescription>
          </DialogHeader>
          {confirmando && turmaDestino ? (
            <p className="text-sm">
              Confirma {alvo?.turma ? "transferir" : "atribuir"} <strong>{alvo?.nome}</strong> {alvo?.turma ? `de ${alvo.turma.nome} para` : "para a turma"}{" "}
              <strong>{turmaDestino.nome}</strong>? As presenças já registradas permanecem nos encontros da turma anterior.
            </p>
          ) : turmasCompativeis.length === 0 ? (
            <ErrorState message="Não há outra turma ativa compatível com a etapa deste catequizando." />
          ) : (
            <div className="space-y-2">
              <Label htmlFor="turma-destino">Turmas disponíveis{alvo?.etapa ? ` (${alvo.etapa.nome})` : ""}</Label>
              <select id="turma-destino" className={SELECT_CLASS} value={turmaEscolhida} onChange={(e) => setTurmaEscolhida(e.target.value)}>
                <option value="">Selecione a turma</option>
                {turmasCompativeis.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                    {!alvo?.etapa ? ` — ${t.etapa?.nome ?? ""}` : ""}
                    {t._count ? ` (${t._count.catequizandos} catequizando(s))` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <DialogFooter>
            {!confirmando && alvo?.matriculaId && (
              <Button
                variant="ghost"
                className="sm:mr-auto"
                disabled={salvando}
                onClick={() => {
                  setCorrigindo({ matriculaId: alvo.matriculaId as string, nome: alvo.nome, etapaAtual: alvo.etapa, turmaAtual: alvo.turma });
                  setAlvo(null);
                }}
              >
                Corrigir etapa
              </Button>
            )}
            <Button variant="outline" onClick={confirmando ? () => setConfirmando(false) : fechar} disabled={salvando}>
              {confirmando ? "Voltar" : "Cancelar"}
            </Button>
            {confirmando ? (
              <Button onClick={() => void aplicar()} disabled={salvando}>{salvando ? "Salvando..." : "Confirmar"}</Button>
            ) : (
              <Button onClick={() => setConfirmando(true)} disabled={!turmaEscolhida}>Continuar</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CorrigirEtapaDialog
        alvo={corrigindo}
        onClose={() => setCorrigindo(null)}
        onDone={(mensagem) => {
          setCorrigindo(null);
          toast({ title: "Etapa corrigida", description: mensagem });
          void carregar();
        }}
      />
    </DashboardShell>
  );
}

export default AtribuirTurmaPage;
