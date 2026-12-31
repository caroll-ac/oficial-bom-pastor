import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { ArquivoDocumento } from "@/components/matriculas/ArquivoDocumento";
import { CorrigirEtapaDialog, type AlvoCorrecaoEtapa } from "@/components/turmas/CorrigirEtapaDialog";
import { DesvincularTurmaDialog, type AlvoDesvinculo } from "@/components/turmas/DesvincularTurmaDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  formatarData,
  podeGerenciar,
  rotuloSituacao,
  useCatequizandosRota,
  type CatequizandoDetalhe,
} from "@/lib/catequizandosAdmin";
import { SELECT_CLASS, mensagemDeErro, useTurmasRota } from "@/lib/turmasAdmin";

type Documento = {
  id: string;
  nomeArquivo: string;
  tipoDocumento: string;
  status: string;
  parecer: string | null;
  dataEnvio: string | null;
  arquivoDisponivel: boolean;
};
type Analise = { id: string; resultado: string; parecer: string | null; decididoEm: string; usuarioNome: string };
type MatriculaInfo = {
  protocolo: string;
  status: string;
  dataSolicitacao: string | null;
  etapa: { id: string; nome: string };
  documentos: Documento[];
  analisesSecretaria: Analise[];
};
type TurmaOpcao = { id: string; nome: string; etapa?: { id: string } };

function Campo({ rotulo, valor }: { rotulo: string; valor?: string | null }) {
  return (
    <div>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{valor || "—"}</dd>
    </div>
  );
}

export default function GerenciarCatequizando() {
  const { id = "" } = useParams();
  const rota = useCatequizandosRota();
  const turmasRota = useTurmasRota();
  const { role } = useAuth();
  const gerencia = podeGerenciar(role);

  const [c, setC] = useState<CatequizandoDetalhe | null>(null);
  const [matricula, setMatricula] = useState<MatriculaInfo | null>(null);
  const [erroMatricula, setErroMatricula] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [corrigindo, setCorrigindo] = useState<AlvoCorrecaoEtapa | null>(null);
  const [desvinculando, setDesvinculando] = useState<AlvoDesvinculo | null>(null);

  // remanejamento / atribuição de turma
  const [turmaDialog, setTurmaDialog] = useState(false);
  const [turmas, setTurmas] = useState<TurmaOpcao[]>([]);
  const [destinoId, setDestinoId] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroTurma, setErroTurma] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    setErroMatricula("");
    try {
      const response = await api.get(`/api/catequizandos/${id}`);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar o catequizando"));
      const dados: CatequizandoDetalhe = await response.json();
      setC(dados);
      setMatricula(null);
      if (dados.matriculaId) {
        const rm = await api.get(`/api/matriculas/${dados.matriculaId}`);
        if (rm.ok) setMatricula(await rm.json());
        else setErroMatricula(await mensagemDeErro(rm, "Não foi possível carregar a matrícula"));
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar o catequizando");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const abrirTurma = async () => {
    setDestinoId("");
    setConfirmando(false);
    setErroTurma("");
    setTurmaDialog(true);
    try {
      const response = await api.get("/api/turmas?limit=100");
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar as turmas"));
      const corpo = await response.json();
      setTurmas(Array.isArray(corpo) ? corpo : (corpo?.turmas ?? []));
    } catch (e) {
      setErroTurma(e instanceof Error ? e.message : "Não foi possível carregar as turmas");
    }
  };

  // Mesma regra do servidor: só turmas da etapa de referência (turma atual ou matrícula).
  const destinos = turmas.filter((t) => t.id !== c?.turma?.id && (!c?.etapa || t.etapa?.id === c.etapa.id));
  const destino = destinos.find((t) => t.id === destinoId);

  const salvarTurma = async () => {
    if (!c || !destino) return;
    setSalvando(true);
    setErroTurma("");
    try {
      const response = await api.put(`/api/catequizandos/${c.id}/turma`, { turmaId: destino.id });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível alterar a turma"));
      setTurmaDialog(false);
      setAviso(`${c.nome} agora está na turma ${destino.nome}.`);
      await carregar();
    } catch (e) {
      setErroTurma(e instanceof Error ? e.message : "Não foi possível alterar a turma");
      setConfirmando(false);
    } finally {
      setSalvando(false);
    }
  };

  const decisoesRota = role === "secretaria" ? "/secretaria/matriculas" : role === "admin" || role === "coordenador" ? "/coordenador/matriculas" : null;

  return (
    <DashboardShell title={c?.nome ?? "Catequizando"} description={gerencia ? "Gerenciar catequizando" : "Consulta de catequizando"}>
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to={rota}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar à lista
          </Link>
        </Button>

        {aviso && <SuccessState message={aviso} />}
        {erro && <ErrorState message={erro} />}
        {carregando && !c ? <LoadingState label="Carregando catequizando..." /> : null}

        {c && (
          <Tabs defaultValue="informacoes" className="space-y-4">
            <TabsList className="flex-wrap">
              <TabsTrigger value="informacoes">Informações</TabsTrigger>
              <TabsTrigger value="matricula">Matrícula</TabsTrigger>
              <TabsTrigger value="turma">Turma</TabsTrigger>
              <TabsTrigger value="documentos">Documentos</TabsTrigger>
            </TabsList>

            <TabsContent value="informacoes" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Dados cadastrais</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <Campo rotulo="Nome" valor={c.nome} />
                    <Campo rotulo="Data de nascimento" valor={formatarData(c.dataNascimento)} />
                    <Campo rotulo="Sexo" valor={c.sexo} />
                    <Campo rotulo="Endereço" valor={c.endereco} />
                    <Campo rotulo="Telefone de emergência" valor={c.telefoneEmergencia} />
                    <Campo rotulo="Situação cadastral" valor={c.situacao} />
                    <Campo rotulo="Ingresso" valor={formatarData(c.dataIngresso)} />
                    <Campo rotulo="Situação da matrícula" valor={rotuloSituacao(c.situacaoMatricula)} />
                  </dl>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Responsável vinculado</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-3 text-sm sm:grid-cols-3">
                    <Campo rotulo="Nome" valor={c.responsavel?.nome} />
                    <Campo rotulo="E-mail" valor={c.responsavel?.email} />
                    <Campo rotulo="Telefone" valor={c.responsavel?.telefone} />
                  </dl>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="matricula" className="space-y-4">
              {erroMatricula && <ErrorState message={erroMatricula} />}
              {!c.matriculaId ? (
                <Card>
                  <CardContent className="pt-6 text-sm text-muted-foreground">Este catequizando não possui matrícula vinculada.</CardContent>
                </Card>
              ) : (
                matricula && (
                  <>
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">Matrícula #{matricula.protocolo}</CardTitle>
                        <CardDescription>A etapa só pode ser corrigida pela matrícula, mantendo etapa, turma e histórico consistentes.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <dl className="grid gap-3 text-sm sm:grid-cols-3">
                          <Campo rotulo="Etapa" valor={matricula.etapa.nome} />
                          <div>
                            <dt className="text-muted-foreground">Situação</dt>
                            <dd><Badge variant={matricula.status === "APROVADA" ? "default" : "outline"}>{rotuloSituacao(matricula.status)}</Badge></dd>
                          </div>
                          <Campo rotulo="Solicitada em" valor={formatarData(matricula.dataSolicitacao)} />
                        </dl>
                        <div className="flex flex-wrap gap-2">
                          {gerencia && (
                            <Button
                              variant="outline"
                              onClick={() =>
                                setCorrigindo({
                                  matriculaId: matricula.protocolo,
                                  nome: c.nome,
                                  etapaAtual: matricula.etapa,
                                  turmaAtual: c.turma ? { id: c.turma.id, nome: c.turma.nome } : null,
                                })
                              }
                            >
                              Corrigir etapa
                            </Button>
                          )}
                          {decisoesRota && (
                            <Button variant="ghost" asChild>
                              <Link to={decisoesRota}>Ver análises e decisões de matrícula</Link>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">Histórico disponível</CardTitle>
                        <CardDescription>Análises da Secretaria registradas nesta matrícula.</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {matricula.analisesSecretaria.length === 0 ? (
                          <p className="text-sm text-muted-foreground">Nenhuma análise registrada.</p>
                        ) : (
                          <ul className="space-y-3 text-sm">
                            {matricula.analisesSecretaria.map((a) => (
                              <li key={a.id} className="rounded-md border p-3">
                                <p className="font-medium">
                                  {a.resultado} · {a.usuarioNome} · {formatarData(a.decididoEm)}
                                </p>
                                {a.parecer && <p className="text-muted-foreground">{a.parecer}</p>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    </Card>
                  </>
                )
              )}
            </TabsContent>

            <TabsContent value="turma" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Turma atual</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {c.turma ? (
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      <Campo rotulo="Turma" valor={c.turma.nome} />
                      <Campo rotulo="Etapa" valor={c.etapa?.nome} />
                      <Campo rotulo="Ano" valor={c.turma.ano != null ? String(c.turma.ano) : null} />
                      <Campo rotulo="Horário" valor={c.turma.horario} />
                      <Campo rotulo="Local" valor={c.turma.local} />
                    </dl>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Sem turma{c.etapa ? ` (etapa da matrícula: ${c.etapa.nome})` : ""}.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {gerencia && (
                      <Button onClick={() => void abrirTurma()}>{c.turma ? "Remanejar turma" : "Atribuir turma"}</Button>
                    )}
                    {gerencia && c.turma && (
                      <Button variant="outline" onClick={() => setDesvinculando({ id: c.id, nome: c.nome, turmaNome: c.turma!.nome })}>
                        Desvincular da turma
                      </Button>
                    )}
                    {gerencia && c.turma && (
                      <Button variant="outline" asChild>
                        <Link to={`${turmasRota}/${c.turma.id}`}>Consultar vínculos da turma</Link>
                      </Button>
                    )}
                  </div>
                  {!gerencia && <p className="text-xs text-muted-foreground">Seu perfil consulta a turma, mas não altera etapa ou turma.</p>}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="documentos" className="space-y-4">
              {!c.matriculaId ? (
                <Card>
                  <CardContent className="pt-6 text-sm text-muted-foreground">Sem matrícula, não há documentos vinculados.</CardContent>
                </Card>
              ) : erroMatricula ? (
                <ErrorState message={erroMatricula} />
              ) : (
                matricula && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Situação documental</CardTitle>
                      <CardDescription>
                        {matricula.documentos.length === 0
                          ? "Nenhum documento enviado."
                          : `${matricula.documentos.filter((d) => d.status === "APROVADO").length} de ${matricula.documentos.length} documento(s) aprovado(s).`}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-3 text-sm">
                        {matricula.documentos.map((d) => (
                          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                            <div>
                              <p className="font-medium">{d.tipoDocumento}</p>
                              <p className="text-muted-foreground">
                                {d.nomeArquivo} · enviado em {formatarData(d.dataEnvio)}
                              </p>
                              {d.parecer && <p className="text-muted-foreground">Parecer: {d.parecer}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant={d.status === "APROVADO" ? "default" : "outline"}>{d.status}</Badge>
                              <ArquivoDocumento key={`${d.id}-${d.dataEnvio}`} matriculaId={matricula.protocolo} documentoId={d.id} disponivel={d.arquivoDisponivel} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>

      <CorrigirEtapaDialog
        alvo={corrigindo}
        onClose={() => setCorrigindo(null)}
        onDone={(mensagem) => {
          setCorrigindo(null);
          setAviso(mensagem);
          void carregar();
        }}
      />

      <DesvincularTurmaDialog
        alvo={desvinculando}
        onClose={() => setDesvinculando(null)}
        onDone={(mensagem) => {
          setDesvinculando(null);
          setAviso(mensagem);
          void carregar();
        }}
      />

      <Dialog open={turmaDialog} onOpenChange={(aberto) => !aberto && !salvando && setTurmaDialog(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{c?.turma ? "Remanejar turma" : "Atribuir turma"}</DialogTitle>
            <DialogDescription>
              {c?.nome}
              {c?.turma ? ` · turma atual: ${c.turma.nome}` : ""}
              {c?.etapa ? ` · etapa: ${c.etapa.nome}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="turma-destino-cat">Turma de destino</Label>
            <select id="turma-destino-cat" className={SELECT_CLASS} value={destinoId} disabled={confirmando || salvando} onChange={(e) => setDestinoId(e.target.value)}>
              <option value="">Selecione a turma</option>
              {destinos.map((t) => (
                <option key={t.id} value={t.id}>{t.nome}</option>
              ))}
            </select>
            {destinos.length === 0 && !erroTurma && <p className="text-sm text-muted-foreground">Nenhuma outra turma da mesma etapa disponível.</p>}
          </div>
          {confirmando && destino && (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Confirma {c?.turma ? `mover ${c.nome} de ${c.turma.nome} para` : `atribuir ${c?.nome} a`} <strong>{destino.nome}</strong>? O histórico de frequência é preservado.
            </div>
          )}
          {erroTurma && <ErrorState message={erroTurma} />}
          <DialogFooter>
            <Button variant="outline" disabled={salvando} onClick={() => (confirmando ? setConfirmando(false) : setTurmaDialog(false))}>
              {confirmando ? "Voltar" : "Cancelar"}
            </Button>
            {confirmando ? (
              <Button disabled={salvando} onClick={() => void salvarTurma()}>{salvando ? "Salvando..." : "Confirmar"}</Button>
            ) : (
              <Button disabled={!destinoId} onClick={() => setConfirmando(true)}>Continuar</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
