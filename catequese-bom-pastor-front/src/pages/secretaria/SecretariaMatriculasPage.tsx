import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileText, Search } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { HistoricoAnalisesSecretaria, type AnaliseSecretaria } from "@/components/matriculas/HistoricoAnalisesSecretaria";
import { OperacoesDocumentos } from "@/components/matriculas/OperacoesDocumentos";
import { ArquivoDocumento } from "@/components/matriculas/ArquivoDocumento";
import { MatriculaStatusBadge } from "@/components/matriculas/MatriculaStatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { statusMatriculaConfig } from "@/lib/matriculaStatus";
import { FILTROS_MATRICULA, situacaoOperacional, type SituacaoOperacional } from "@/lib/matriculaSecretaria";
import { EmptyState } from "@/components/layout/PageStates";
import { API_ROUTES } from "@/lib/routes";
import { COORDENADOR_NAV_ITEMS, SECRETARIA_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { cn } from "@/lib/utils";

// Espelha MatriculaResponseDto do backend (GET /api/matriculas).
interface MatriculaResponse {
  protocolo: string;
  responsavel: {
    nome: string;
    cpf: string;
    parentesco: string;
    dataNascimento: string;
    telefone: string;
    whatsapp: string;
    email: string;
  };
  catequizando: {
    nome: string;
    dataNascimento: string;
    endereco: string;
    telefoneEmergencia: string;
  };
  etapa: { id: string; nome: string };
  status: string;
  dataSolicitacao: string | null;
  ultimaAnaliseSecretaria?: string | null;
}

// Espelha MatriculaDetalheResponseDto do backend (GET /api/matriculas/:id).
interface DocumentoResponse {
  id: string;
  nomeArquivo: string;
  tipoDocumento: string;
  arquivoDisponivel: boolean;
  status: string;
  parecer: string | null;
  dataEnvio: string | null;
}

interface MatriculaDetalheResponse extends MatriculaResponse {
  documentos: DocumentoResponse[];
  analisesSecretaria: AnaliseSecretaria[];
}

const tiposDocumento: Record<string, string> = {
  CERTIDAO_NASCIMENTO: "Certidão de Nascimento",
  CERTIFICADO_BATISMO: "Certificado de Batismo",
  COMPROVANTE_ENDERECO: "Comprovante de Residência",
};

const statusDocumentoConfig: Record<string, { label: string; className: string }> = {
  PENDENTE: { label: "Pendente", className: "border-transparent bg-gray-100 text-gray-800" },
  APROVADO: { label: "Aprovado", className: "border-transparent bg-green-100 text-green-800" },
  REJEITADO: { label: "Rejeitado", className: "border-transparent bg-red-100 text-red-800" },
};

const TODOS = "TODOS";
const PARECER_MIN = 5;
const PARECER_MAX = 1000;

const resultadosAnalise = [
  { valor: "DOCUMENTACAO_OK", label: "Documentação OK" },
  { valor: "PENDENCIA_DOCUMENTAL", label: "Pendência documental" },
  { valor: "OBSERVACAO", label: "Observação" },
];

const formatarData = (iso: string | null) => {
  if (!iso) return "—";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "—";
  return data.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

const Dado = ({ label, valor }: { label: string; valor: string }) => (
  <div>
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="break-words text-sm font-medium">{valor || "—"}</dd>
  </div>
);

export default function SecretariaMatriculasPage() {
  const { role } = useAuth();
  const location = useLocation();
  const podeOperar = role === "secretaria" || role === "coordenador" || role === "admin";
  const [matriculas, setMatriculas] = useState<MatriculaResponse[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState(() => new URLSearchParams(location.search).get("protocolo") ?? "");
  const [filtroStatus, setFiltroStatus] = useState(TODOS);
  const [filtroOper, setFiltroOper] = useState<SituacaoOperacional>(() => {
    const f = new URLSearchParams(location.search).get("filtro");
    return f && f in FILTROS_MATRICULA ? FILTROS_MATRICULA[f as keyof typeof FILTROS_MATRICULA] : null;
  });
  const [ordem, setOrdem] = useState<"prioridade" | "recentes" | "antigas">("prioridade");
  const [selecionada, setSelecionada] = useState<MatriculaResponse | null>(null);
  const [detalhe, setDetalhe] = useState<MatriculaDetalheResponse | null>(null);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);
  const [erroDetalhe, setErroDetalhe] = useState<string | null>(null);
  const protocoloAtual = useRef<string | null>(null);
  const navegacaoProcessada = useRef<string | null>(null);
  const [resultado, setResultado] = useState("");
  const [parecer, setParecer] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const { toast } = useToast();
  const carregarDetalhe = useCallback(async (protocolo: string, aposRegistro = false) => {
    protocoloAtual.current = protocolo;
    setCarregandoDetalhe(true);
    setErroDetalhe(null);
    if (!aposRegistro) setDetalhe(null);
    try {
      const response = await api.get(`${API_ROUTES.matriculas}/${encodeURIComponent(protocolo)}`);
      if (!response.ok) {
        const mensagens: Record<number, string> = {
          400: "Protocolo inválido.",
          401: "Sessão expirada. Faça login novamente.",
          403: "Você não tem permissão para visualizar esta matrícula.",
          404: "Matrícula não encontrada.",
        };
        throw new Error(mensagens[response.status] ?? "Não foi possível carregar os detalhes da matrícula.");
      }
      const dados: MatriculaDetalheResponse = await response.json();
      if (protocoloAtual.current === protocolo) {
        setDetalhe(dados);
        setMatriculas((atuais) => atuais.map((matricula) => matricula.protocolo === protocolo ? {
          ...matricula,
          status: dados.status,
          responsavel: dados.responsavel,
          catequizando: dados.catequizando,
          etapa: dados.etapa,
          dataSolicitacao: dados.dataSolicitacao,
        } : matricula));
      }
    } catch (e) {
      if (protocoloAtual.current === protocolo) {
        const mensagem = e instanceof Error ? e.message : "Não foi possível carregar os detalhes da matrícula.";
        setErroDetalhe(aposRegistro ? `A operação foi registrada, mas os detalhes não puderam ser atualizados. ${mensagem}` : mensagem);
      }
    } finally {
      if (protocoloAtual.current === protocolo) setCarregandoDetalhe(false);
    }
  }, []);

  const abrir = (matricula: MatriculaResponse) => {
    setSelecionada(matricula);
    setResultado("");
    setParecer("");
    setErroForm(null);
    carregarDetalhe(matricula.protocolo);
  };

  const fechar = () => {
    if (enviandoRef.current) return;
    protocoloAtual.current = null;
    setSelecionada(null);
    setDetalhe(null);
    setErroDetalhe(null);
    setCarregandoDetalhe(false);
    setErroForm(null);
  };

  const registrarParecer = async () => {
    if (!podeOperar || !selecionada || !detalhe || !["PENDENTE", "AGUARDANDO_COORDENADOR"].includes(detalhe.status) || enviandoRef.current || erroDetalhe) return;
    const protocolo = selecionada.protocolo;
    const texto = parecer.trim();

    if (!resultado) {
      setErroForm("Selecione o resultado da análise.");
      return;
    }
    if (texto.length < PARECER_MIN || texto.length > PARECER_MAX) {
      setErroForm(`O parecer deve ter entre ${PARECER_MIN} e ${PARECER_MAX} caracteres.`);
      return;
    }

    setErroForm(null);
    enviandoRef.current = true;
    setEnviando(true);
    try {
      const response = await api.post(
        `${API_ROUTES.matriculas}/${encodeURIComponent(protocolo)}/parecer-secretaria`,
        { resultado, parecer: texto },
      );
      if (!response.ok) {
        const mensagens: Record<number, string> = {
          400: "Dados inválidos. Revise o resultado e o parecer.",
          401: "Sessão expirada. Faça login novamente.",
          403: "Você não tem permissão para registrar o parecer.",
          404: "Matrícula não encontrada.",
          409: "Esta matrícula não permite mais análises. Atualize a lista.",
        };
        throw new Error(mensagens[response.status] ?? "Não foi possível registrar o parecer. Tente novamente.");
      }

      if (protocoloAtual.current === protocolo) {
        setResultado("");
        setParecer("");
      }
      toast({
        title: "Parecer registrado",
        description: `Análise da matrícula ${protocolo} registrada. A decisão final é responsabilidade do Coordenador.`,
      });
      if (protocoloAtual.current === protocolo) await carregarDetalhe(protocolo, true);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erro ao registrar parecer",
        description: e instanceof Error ? e.message : "Não foi possível registrar o parecer. Tente novamente.",
      });
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const response = await api.get(API_ROUTES.matriculas);
      if (!response.ok) {
        const mensagens: Record<number, string> = {
          401: "Sessão expirada. Faça login novamente.",
          403: "Você não tem permissão para visualizar as matrículas.",
        };
        throw new Error(mensagens[response.status] ?? "Não foi possível carregar as matrículas.");
      }
      setMatriculas(await response.json());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar as matrículas.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    const protocolo = new URLSearchParams(location.search).get("protocolo");
    if (!protocolo || carregando || erro || navegacaoProcessada.current === location.key) return;
    navegacaoProcessada.current = location.key;
    setBusca(protocolo);
    const matricula = matriculas.find((item) => item.protocolo === protocolo);
    if (!matricula) {
      toast({ title: "Matrícula não encontrada", description: `Não foi encontrada a matrícula ${protocolo}.`, variant: "destructive" });
      return;
    }
    setSelecionada(matricula);
    setResultado("");
    setParecer("");
    setErroForm(null);
    void carregarDetalhe(protocolo);
  }, [carregando, erro, matriculas, location.key, location.search, carregarDetalhe, toast]);

  const operacional = (m: MatriculaResponse) => situacaoOperacional(m.status, m.ultimaAnaliseSecretaria);
  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const peso = (m: MatriculaResponse) => {
      const o = situacaoOperacional(m.status, m.ultimaAnaliseSecretaria);
      return o === "AGUARDANDO_PARECER" ? 0 : o === "PENDENCIA_DOCUMENTAL" ? 1 : o === "AGUARDANDO_COORDENADOR" ? 2 : 3;
    };
    const tempo = (m: MatriculaResponse) => (m.dataSolicitacao ? new Date(m.dataSolicitacao).getTime() : 0);
    return matriculas
      .filter((m) => {
        if (filtroStatus !== TODOS && m.status !== filtroStatus) return false;
        if (filtroOper && operacional(m) !== filtroOper) return false;
        if (!termo) return true;
        return [m.protocolo, m.responsavel.nome, m.catequizando.nome].some((v) => v.toLowerCase().includes(termo));
      })
      .sort((x, y) =>
        ordem === "recentes" ? tempo(y) - tempo(x) : ordem === "antigas" ? tempo(x) - tempo(y) : peso(x) - peso(y) || tempo(x) - tempo(y),
      );
  }, [matriculas, busca, filtroStatus, filtroOper, ordem]);

  const indicadores: { titulo: string; valor: number; hint: string; filtro: SituacaoOperacional | "TOTAL" }[] = [
    { titulo: "Aguardando parecer", valor: matriculas.filter((m) => operacional(m) === "AGUARDANDO_PARECER").length, hint: "Sem análise da Secretaria", filtro: "AGUARDANDO_PARECER" },
    { titulo: "Pendência documental", valor: matriculas.filter((m) => operacional(m) === "PENDENCIA_DOCUMENTAL").length, hint: "Documentação a regularizar", filtro: "PENDENCIA_DOCUMENTAL" },
    { titulo: "Aguardando Coordenador", valor: matriculas.filter((m) => operacional(m) === "AGUARDANDO_COORDENADOR").length, hint: "Para decisão final", filtro: "AGUARDANDO_COORDENADOR" },
    { titulo: "Total de solicitações", valor: matriculas.length, hint: "Todas as matrículas", filtro: "TOTAL" },
  ];
  const abertas = (m: MatriculaResponse) => ["PENDENTE", "AGUARDANDO_COORDENADOR"].includes(m.status);

  return (
    <DashboardShell
      items={role === "coordenador" ? COORDENADOR_NAV_ITEMS : SECRETARIA_NAV_ITEMS}
      title={role === "coordenador" ? "Operações de matrículas" : "Análise de matrículas"}
      description="Acompanhe matrículas e registre análises documentais. A decisão final é responsabilidade do Coordenador."
    >
          {!carregando && !erro && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {indicadores.map((i) => {
                const ativo = i.filtro === "TOTAL" ? filtroOper === null : filtroOper === i.filtro;
                return (
                  <button
                    key={i.titulo}
                    type="button"
                    aria-pressed={ativo}
                    onClick={() => setFiltroOper(i.filtro === "TOTAL" || filtroOper === i.filtro ? null : i.filtro)}
                    className={cn("rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", ativo && "border-primary ring-1 ring-primary")}
                  >
                    <p className="text-sm text-muted-foreground">{i.titulo}</p>
                    <p className="mt-1 text-2xl font-bold">{i.valor}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{i.hint}</p>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-col gap-2 lg:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por protocolo, responsável ou catequizando"
                aria-label="Buscar matrículas"
                className="pl-9"
              />
            </div>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="lg:w-56" aria-label="Filtrar por status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos os status</SelectItem>
                {Object.entries(statusMatriculaConfig).map(([valor, { label }]) => (
                  <SelectItem key={valor} value={valor}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={ordem} onValueChange={(v) => setOrdem(v as typeof ordem)}>
              <SelectTrigger className="lg:w-52" aria-label="Ordenar por">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="prioridade">Prioridade da Secretaria</SelectItem>
                <SelectItem value="recentes">Mais recentes</SelectItem>
                <SelectItem value="antigas">Mais antigas</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {erro && (
            <div role="alert" className="flex flex-col gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between">
              <span>{erro}</span>
              <Button size="sm" variant="outline" onClick={carregar}>Tentar novamente</Button>
            </div>
          )}

          {carregando ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">Carregando matrículas...</p>
          ) : !erro && filtradas.length === 0 ? (
            <EmptyState
              icon={Search}
              title={matriculas.length === 0 ? "Nenhuma matrícula registrada" : "Nenhuma matrícula encontrada"}
              description={matriculas.length === 0 ? "As solicitações de matrícula aparecem aqui." : "Ajuste a busca ou os filtros."}
            />
          ) : (
            !erro && (
              <div className="overflow-x-auto rounded-md border bg-card">
                <p className="border-b px-4 py-2 text-xs text-muted-foreground">{filtradas.length} de {matriculas.length} matrículas</p>
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Protocolo</TableHead>
                      <TableHead>Catequizando</TableHead>
                      <TableHead>Responsável</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtradas.map((m) => {
                      const oper = operacional(m);
                      const precisaAcao = oper === "AGUARDANDO_PARECER" || oper === "PENDENCIA_DOCUMENTAL";
                      return (
                        <TableRow key={m.protocolo} className={cn(precisaAcao && "bg-amber-50/50")}>
                          <TableCell className="whitespace-nowrap font-medium">{m.protocolo}</TableCell>
                          <TableCell className="whitespace-nowrap">{m.catequizando.nome}</TableCell>
                          <TableCell className="whitespace-nowrap">{m.responsavel.nome}</TableCell>
                          <TableCell className="whitespace-nowrap">{m.etapa.nome}</TableCell>
                          <TableCell className="whitespace-nowrap">{formatarData(m.dataSolicitacao)}</TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <MatriculaStatusBadge status={m.status} />
                              {oper === "AGUARDANDO_PARECER" && <span className="text-xs font-medium text-amber-700">Aguardando parecer</span>}
                              {oper === "PENDENCIA_DOCUMENTAL" && m.status !== "PENDENCIA_DOCUMENTAL" && <span className="text-xs font-medium text-amber-700">Pendência apontada</span>}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button size="sm" variant={precisaAcao && podeOperar && abertas(m) ? "default" : "outline"} onClick={() => abrir(m)}>
                              {podeOperar && abertas(m) ? "Analisar" : "Visualizar"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )
          )}
      <Dialog open={!!selecionada} onOpenChange={(aberto) => !aberto && fechar()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selecionada && (
            <>
              <DialogHeader>
                <DialogTitle>Matrícula {selecionada.protocolo}</DialogTitle>
                <DialogDescription asChild>
                  <div className="flex items-center gap-2">
                    <MatriculaStatusBadge status={(detalhe ?? selecionada).status} />
                    <span>{(detalhe ?? selecionada).etapa.nome} • {formatarData((detalhe ?? selecionada).dataSolicitacao)}</span>
                  </div>
                </DialogDescription>
              </DialogHeader>

              {carregandoDetalhe && (
                <p role="status" className="py-6 text-center text-sm text-muted-foreground">
                  Carregando detalhes da matrícula...
                </p>
              )}

              {erroDetalhe && (
                <div role="alert" className="flex flex-col gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between">
                  <span>{erroDetalhe}</span>
                  <Button size="sm" variant="outline" onClick={() => carregarDetalhe(selecionada.protocolo, !!detalhe)}>
                    Tentar novamente
                  </Button>
                </div>
              )}

              {detalhe && (
                <>
                  <section className="space-y-2">
                    <h3 className="font-display font-semibold">Dados do Catequizando</h3>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <Dado label="Nome" valor={detalhe.catequizando.nome} />
                      <Dado label="Nascimento" valor={formatarData(detalhe.catequizando.dataNascimento)} />
                      <Dado label="Etapa" valor={detalhe.etapa.nome} />
                      <Dado label="Telefone de emergência" valor={detalhe.catequizando.telefoneEmergencia} />
                      <div className="sm:col-span-2"><Dado label="Endereço" valor={detalhe.catequizando.endereco} /></div>
                    </dl>
                  </section>

                  <section className="space-y-2">
                    <h3 className="font-display font-semibold">Dados do Responsável</h3>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <Dado label="Nome" valor={detalhe.responsavel.nome} />
                      <Dado label="CPF" valor={detalhe.responsavel.cpf} />
                      <Dado label="Parentesco" valor={detalhe.responsavel.parentesco} />
                      <Dado label="Telefone" valor={detalhe.responsavel.telefone} />
                      <Dado label="WhatsApp" valor={detalhe.responsavel.whatsapp} />
                      <Dado label="E-mail" valor={detalhe.responsavel.email} />
                    </dl>
                  </section>

                  <section className="space-y-2">
                    <h3 className="font-display font-semibold">Documentos</h3>
                    {detalhe.documentos.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nenhum documento enviado.</p>
                    ) : (
                      <ul className="space-y-2">
                        {detalhe.documentos.map((d) => {
                          const status = statusDocumentoConfig[d.status] ?? {
                            label: d.status,
                            className: "border-transparent bg-gray-100 text-gray-800",
                          };
                          return (
                            <li key={d.id} className="space-y-2 rounded-md border p-3 text-sm">
                              <div className="flex items-start justify-between gap-2">
                                <span className="flex min-w-0 items-start gap-2">
                                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                  <span className="min-w-0">
                                    <span className="block font-medium">{tiposDocumento[d.tipoDocumento] ?? d.tipoDocumento}</span>
                                    <span className="block break-all text-muted-foreground">{d.nomeArquivo}</span>
                                  </span>
                                </span>
                                <Badge className={cn("whitespace-nowrap", status.className)}>{status.label}</Badge>
                              </div>
                              <dl className="grid gap-2 sm:grid-cols-2">
                                <Dado label="Data de envio" valor={formatarData(d.dataEnvio)} />
                                <Dado label="Parecer" valor={d.parecer ?? ""} />
                              </dl>
                              <ArquivoDocumento key={`${d.id}-${d.dataEnvio}`} matriculaId={detalhe.protocolo} documentoId={d.id} disponivel={d.arquivoDisponivel} />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  <HistoricoAnalisesSecretaria analises={detalhe.analisesSecretaria} />

                  {podeOperar && ["PENDENTE", "AGUARDANDO_COORDENADOR"].includes(detalhe.status) && (
                    <OperacoesDocumentos
                      key={detalhe.protocolo}
                      protocolo={detalhe.protocolo}
                      documentos={detalhe.documentos}
                      disabled={enviando || carregandoDetalhe || !!erroDetalhe}
                      aoSalvar={() => carregarDetalhe(detalhe.protocolo, true)}
                      aoEnviarChange={(valor) => { enviandoRef.current = valor; setEnviando(valor); }}
                    />
                  )}

                  <section className="space-y-3 border-t pt-4">
                    <h3 className="font-display font-semibold">Análise ou observação da Secretaria</h3>
                    <p className="text-sm text-muted-foreground">
                      A análise não altera o status da matrícula. A decisão final é responsabilidade do Coordenador.
                    </p>
                    {!podeOperar ? (
                      <p className="text-sm text-muted-foreground">Você não tem permissão para registrar análises.</p>
                    ) : !["PENDENTE", "AGUARDANDO_COORDENADOR"].includes(detalhe.status) ? (
                      <p className="text-sm text-muted-foreground">
                        Esta matrícula não permite mais análises documentais.
                      </p>
                    ) : (
                      <form
                        className="space-y-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          registrarParecer();
                        }}
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="resultado-analise">Resultado *</Label>
                          <Select value={resultado} onValueChange={setResultado} disabled={enviando}>
                            <SelectTrigger id="resultado-analise">
                              <SelectValue placeholder="Selecione o resultado" />
                            </SelectTrigger>
                            <SelectContent>
                              {resultadosAnalise.map((r) => (
                                <SelectItem key={r.valor} value={r.valor}>{r.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="parecer-secretaria">Parecer *</Label>
                          <Textarea
                            id="parecer-secretaria"
                            value={parecer}
                            onChange={(e) => setParecer(e.target.value)}
                            maxLength={PARECER_MAX}
                            rows={4}
                            disabled={enviando}
                            placeholder="Descreva a análise ou observação"
                          />
                          <p className="text-right text-xs text-muted-foreground">
                            {parecer.length}/{PARECER_MAX} (mínimo {PARECER_MIN})
                          </p>
                        </div>
                        {erroForm && <p role="alert" className="text-sm text-destructive">{erroForm}</p>}
                        <Button type="submit" disabled={enviando || carregandoDetalhe || !!erroDetalhe} className="w-full sm:w-auto">
                          {enviando ? "Registrando..." : "Registrar análise ou observação"}
                        </Button>
                      </form>
                    )}
                  </section>
                  {(role === "coordenador" || role === "admin") && !enviando && (
                    <Button variant="outline" asChild>
                      <Link to={`/coordenador/matriculas?protocolo=${encodeURIComponent(detalhe.protocolo)}`}>Voltar à decisão</Link>
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
