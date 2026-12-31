import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { MatriculaStatusBadge } from "@/components/matriculas/MatriculaStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  SITUACOES_CATEQUIZANDO,
  SITUACOES_MATRICULA,
  podeGerenciar,
  rotuloSituacao,
  useCatequizandosRota,
  type CatequizandoLista,
} from "@/lib/catequizandosAdmin";
import { SELECT_CLASS, mensagemDeErro } from "@/lib/turmasAdmin";

const POR_PAGINA = 20;
const SEM_TURMA = "__sem_turma__";

type Opcao = { id: string; nome: string };

export default function ListaCatequizandos() {
  const navigate = useNavigate();
  const rota = useCatequizandosRota();
  const { role } = useAuth();
  const gerencia = podeGerenciar(role);

  const [itens, setItens] = useState<CatequizandoLista[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [etapaId, setEtapaId] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [situacao, setSituacao] = useState("");
  const [situacaoCat, setSituacaoCat] = useState("");
  const [etapas, setEtapas] = useState<Opcao[]>([]);
  const [turmas, setTurmas] = useState<Opcao[]>([]);

  // Opções dos filtros: se alguma falhar, o filtro correspondente apenas não aparece.
  useEffect(() => {
    void (async () => {
      const [re, rt] = await Promise.allSettled([api.get("/api/etapas"), api.get("/api/turmas?limit=100")]);
      if (re.status === "fulfilled" && re.value.ok) {
        const corpo = await re.value.json();
        setEtapas(Array.isArray(corpo) ? corpo : (corpo?.etapas ?? []));
      }
      if (rt.status === "fulfilled" && rt.value.ok) {
        const corpo = await rt.value.json();
        setTurmas(Array.isArray(corpo) ? corpo : (corpo?.turmas ?? []));
      }
    })();
  }, []);

  // Busca no servidor, uma página por vez.
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");
    const params = new URLSearchParams({ limit: String(POR_PAGINA), offset: String(pagina * POR_PAGINA) });
    if (buscaAplicada) params.set("busca", buscaAplicada);
    if (etapaId) params.set("etapaId", etapaId);
    if (situacao) params.set("situacao", situacao);
    if (situacaoCat) params.set("situacaoCatequizando", situacaoCat);
    if (turmaId === SEM_TURMA) params.set("semTurma", "true");
    else if (turmaId) params.set("turmaId", turmaId);
    void (async () => {
      try {
        const response = await api.get(`/api/catequizandos?${params.toString()}`);
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar os catequizandos"));
        const corpo = await response.json();
        if (!ativo) return;
        setItens(corpo.catequizandos ?? []);
        setTotal(corpo.total ?? 0);
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar os catequizandos");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [pagina, buscaAplicada, etapaId, turmaId, situacao, situacaoCat]);

  const aplicar = (fn: () => void) => {
    fn();
    setPagina(0);
  };
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const filtrado = Boolean(buscaAplicada || etapaId || turmaId || situacao || situacaoCat);

  return (
    <DashboardShell
      title="Catequizandos"
      description={gerencia ? "Consulte e gerencie os catequizandos, suas matrículas e turmas." : "Consulte os catequizandos, suas matrículas e turmas. Seu perfil não altera etapa nem turma."}
    >
      <div className="space-y-4">
        <Card>
          <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            <form
              className="space-y-2 sm:col-span-2 lg:col-span-4"
              onSubmit={(e) => {
                e.preventDefault();
                aplicar(() => setBuscaAplicada(busca.trim()));
              }}
            >
              <Label htmlFor="busca-catequizando">Buscar por nome</Label>
              <div className="flex gap-2">
                <Input id="busca-catequizando" value={busca} maxLength={100} placeholder="Nome do catequizando" onChange={(e) => setBusca(e.target.value)} />
                <Button type="submit" variant="secondary">
                  <Search className="mr-2 h-4 w-4" /> Buscar
                </Button>
              </div>
            </form>
            {etapas.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="filtro-etapa">Etapa</Label>
                <select id="filtro-etapa" className={SELECT_CLASS} value={etapaId} onChange={(e) => aplicar(() => setEtapaId(e.target.value))}>
                  <option value="">Todas</option>
                  {etapas.map((e) => (
                    <option key={e.id} value={e.id}>{e.nome}</option>
                  ))}
                </select>
              </div>
            )}
            {turmas.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="filtro-turma">Turma</Label>
                <select id="filtro-turma" className={SELECT_CLASS} value={turmaId} onChange={(e) => aplicar(() => setTurmaId(e.target.value))}>
                  <option value="">Todas</option>
                  <option value={SEM_TURMA}>Sem turma</option>
                  {turmas.map((t) => (
                    <option key={t.id} value={t.id}>{t.nome}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="filtro-situacao">Situação da matrícula</Label>
              <select id="filtro-situacao" className={SELECT_CLASS} value={situacao} onChange={(e) => aplicar(() => setSituacao(e.target.value))}>
                <option value="">Todas</option>
                {SITUACOES_MATRICULA.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filtro-situacao-cat">Situação do catequizando</Label>
              <select id="filtro-situacao-cat" className={SELECT_CLASS} value={situacaoCat} onChange={(e) => aplicar(() => setSituacaoCat(e.target.value))}>
                <option value="">Todas</option>
                {SITUACOES_CATEQUIZANDO.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
            {filtrado && (
              <div className="flex items-end">
                <Button
                  variant="outline"
                  onClick={() =>
                    aplicar(() => {
                      setBusca("");
                      setBuscaAplicada("");
                      setEtapaId("");
                      setTurmaId("");
                      setSituacao("");
                      setSituacaoCat("");
                    })
                  }
                >
                  Limpar filtros
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {erro && <ErrorState message={erro} />}

        {carregando ? (
          <LoadingState label="Carregando catequizandos..." />
        ) : !erro && itens.length === 0 ? (
          <EmptyState
            title={filtrado ? "Nenhum catequizando encontrado" : "Nenhum catequizando cadastrado"}
            description={filtrado ? "Ajuste a busca ou os filtros." : undefined}
          />
        ) : (
          !erro && (
            <>
              <div className="overflow-x-auto rounded-md border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Catequizando</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Turma</TableHead>
                      <TableHead>Matrícula</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Responsável</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itens.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.nome}</TableCell>
                        <TableCell>{c.etapa?.nome ?? "—"}</TableCell>
                        <TableCell>{c.turma ? c.turma.nome : <Badge variant="secondary">Sem turma</Badge>}</TableCell>
                        <TableCell>
                          {c.situacaoMatricula ? <MatriculaStatusBadge status={c.situacaoMatricula} /> : <Badge variant="outline">{rotuloSituacao(c.situacaoMatricula)}</Badge>}
                        </TableCell>
                        <TableCell>
                          <Badge variant={c.situacao === "INATIVO" ? "secondary" : "outline"}>{c.situacao === "INATIVO" ? "Inativo" : "Ativo"}</Badge>
                        </TableCell>
                        <TableCell>{c.responsavel?.nome ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => navigate(`${rota}/${c.id}`)}>
                            {gerencia ? "Gerenciar" : "Visualizar"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {total} catequizando(s) · página {pagina + 1} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
                    Anterior
                  </Button>
                  <Button size="sm" variant="outline" disabled={pagina + 1 >= totalPaginas} onClick={() => setPagina((p) => p + 1)}>
                    Próxima
                  </Button>
                </div>
              </div>
            </>
          )
        )}
      </div>
    </DashboardShell>
  );
}
