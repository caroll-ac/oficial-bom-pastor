import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileSearch, Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { OperacoesRematricula, carregarPeriodo, documentLabels, mensagemPeriodo, statusLabels, type AdminRenewal, type Periodo } from "../public/Renovacao";

type Filtro = "" | "pendentes" | "documentos" | "analisadas";

const estiloStatus: Record<string, string> = {
  PENDING: "border-transparent bg-gray-100 text-gray-800",
  APPROVED: "border-transparent bg-green-100 text-green-800",
  REJECTED: "border-transparent bg-red-100 text-red-800",
};
const dataBr = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");
// comprovante do Pix + 3 documentos
const documentosEnviados = (r: AdminRenewal) => (r.comprovanteUrl ? 1 : 0) + r.documentos.filter((d) => d.url).length;
const TOTAL_DOCUMENTOS = 4;
const comPendencia = (r: AdminRenewal) => r.status === "PENDING" && documentosEnviados(r) < TOTAL_DOCUMENTOS;

function Indicador({ titulo, valor, hint, ativo, onClick }: { titulo: string; valor: number; hint: string; ativo: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} className={cn("rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring", ativo && "border-primary ring-1 ring-primary")}>
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </button>
  );
}

export default function SecretariaRenovacoesPage() {
  const [params, setParams] = useSearchParams();
  const [registros, setRegistros] = useState<AdminRenewal[]>([]);
  const [periodo, setPeriodo] = useState<Periodo | null>(null);
  const [erroPeriodo, setErroPeriodo] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(() => {
    const f = params.get("filtro");
    return f === "pendentes" || f === "documentos" || f === "analisadas" ? f : "";
  });
  const [aberta, setAberta] = useState<string | null>(params.get("id"));

  const carregar = useCallback(async () => {
    const response = await api.get(API_ROUTES.renovacoes);
    if (!response.ok) {
      const corpo = await response.json().catch(() => null);
      const msg = corpo?.message;
      throw new Error(typeof msg === "string" ? msg : `Não foi possível carregar as rematrículas (${response.status}).`);
    }
    setRegistros(await response.json());
  }, []);

  useEffect(() => {
    carregar()
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : "Não foi possível carregar as rematrículas."))
      .finally(() => setCarregando(false));
    carregarPeriodo()
      .then(setPeriodo)
      .catch((e: unknown) => setErroPeriodo(e instanceof Error ? e.message : "Não foi possível consultar o período."));
  }, [carregar]);

  const escolher = (f: Filtro) => {
    const novo = filtro === f ? "" : f;
    setFiltro(novo);
    setParams(novo ? { filtro: novo } : {}, { replace: true });
  };

  const contagem = useMemo(
    () => ({
      total: registros.length,
      pendentes: registros.filter((r) => r.status === "PENDING").length,
      documentos: registros.filter(comPendencia).length,
      analisadas: registros.filter((r) => r.status !== "PENDING").length,
    }),
    [registros],
  );

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return registros.filter((r) => {
      if (filtro === "pendentes" && r.status !== "PENDING") return false;
      if (filtro === "documentos" && !comPendencia(r)) return false;
      if (filtro === "analisadas" && r.status === "PENDING") return false;
      return !termo || r.catequizando.nome.toLowerCase().includes(termo) || r.responsavel.nome.toLowerCase().includes(termo);
    });
  }, [registros, busca, filtro]);

  const selecionada = registros.find((r) => r.id === aberta) ?? null;

  return (
    <DashboardShell title="Rematrículas" description="Consulte solicitações e documentos e registre operações documentais. A decisão é do Coordenador.">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          {erroPeriodo ? (
            <p role="alert" className="text-sm text-destructive">{erroPeriodo}</p>
          ) : periodo ? (
            <>
              <Badge className={cn("border-transparent", periodo.aberta ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800")}>{periodo.aberta ? "Período aberto" : "Período fechado"}</Badge>
              <span className="text-sm">{mensagemPeriodo(periodo)}</span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Consultando período...</span>
          )}
          <span className="w-full text-xs text-muted-foreground">A abertura do período é configurada pelo Administrador.</span>
        </CardContent>
      </Card>

      {erro && <ErrorState message={erro} />}
      {carregando ? (
        <LoadingState label="Carregando rematrículas..." />
      ) : (
        !erro && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Indicador titulo="Total de solicitações" valor={contagem.total} hint="Todas" ativo={filtro === ""} onClick={() => escolher("")} />
              <Indicador titulo="Aguardando análise" valor={contagem.pendentes} hint="Sem decisão do Coordenador" ativo={filtro === "pendentes"} onClick={() => escolher("pendentes")} />
              <Indicador titulo="Pendências documentais" valor={contagem.documentos} hint="Documento ou comprovante não enviado" ativo={filtro === "documentos"} onClick={() => escolher("documentos")} />
              <Indicador titulo="Analisadas" valor={contagem.analisadas} hint="Aprovadas ou rejeitadas" ativo={filtro === "analisadas"} onClick={() => escolher("analisadas")} />
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por catequizando ou responsável" className="pl-9" aria-label="Buscar rematrículas" />
            </div>

            {registros.length === 0 ? (
              <EmptyState icon={FileSearch} title="Nenhuma solicitação de rematrícula" description="Quando os responsáveis solicitarem a rematrícula, as solicitações aparecem aqui." />
            ) : filtrados.length === 0 ? (
              <EmptyState icon={Search} title="Nada encontrado" description="Ajuste a busca ou o filtro." />
            ) : (
              <div className="overflow-x-auto rounded-md border bg-card">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Catequizando</TableHead>
                      <TableHead>Responsável</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Solicitação</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Documentos</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtrados.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.catequizando.nome}<span className="block text-xs font-normal text-muted-foreground">Rematrícula {r.ano}</span></TableCell>
                        <TableCell>{r.responsavel.nome}</TableCell>
                        <TableCell>{r.etapa ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{dataBr(r.criadoEm)}</TableCell>
                        <TableCell><Badge className={cn("whitespace-nowrap", estiloStatus[r.status] ?? estiloStatus.PENDING)}>{statusLabels[r.status] ?? r.status}</Badge></TableCell>
                        <TableCell>
                          <span className={cn("whitespace-nowrap text-sm", comPendencia(r) && "font-medium text-amber-700")}>{documentosEnviados(r)}/{TOTAL_DOCUMENTOS} enviados</span>
                        </TableCell>
                        <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => setAberta(r.id)}>Visualizar</Button></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )
      )}

      <Dialog open={!!selecionada} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selecionada && (
            <>
              <DialogHeader>
                <DialogTitle>{selecionada.catequizando.nome} — rematrícula {selecionada.ano}</DialogTitle>
                <DialogDescription asChild>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={cn("whitespace-nowrap", estiloStatus[selecionada.status] ?? estiloStatus.PENDING)}>{statusLabels[selecionada.status] ?? selecionada.status}</Badge>
                    <span>Solicitada em {dataBr(selecionada.criadoEm)}{selecionada.etapa ? ` · ${selecionada.etapa}` : ""}</span>
                  </div>
                </DialogDescription>
              </DialogHeader>

              <section className="space-y-1">
                <h3 className="font-semibold">Responsável</h3>
                <p className="text-sm">{selecionada.responsavel.nome}</p>
                <p className="text-sm text-muted-foreground">{[selecionada.responsavel.email, selecionada.responsavel.telefone].filter(Boolean).join(" · ")}</p>
              </section>

              <section className="space-y-2">
                <h3 className="font-semibold">Documentos</h3>
                <ul className="divide-y rounded-md border text-sm">
                  <li className="flex items-center justify-between gap-2 px-3 py-2">
                    <span>Comprovante do Pix</span>
                    {selecionada.comprovanteUrl ? <a className="text-primary underline" href={selecionada.comprovanteUrl} target="_blank" rel="noopener noreferrer">Abrir</a> : <Badge variant="outline">Não enviado</Badge>}
                  </li>
                  {selecionada.documentos.map((d) => (
                    <li key={d.tipo} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span>{documentLabels[d.tipo] ?? d.tipo}</span>
                      {d.url ? <a className="text-primary underline" href={d.url} target="_blank" rel="noopener noreferrer">Abrir</a> : <Badge variant="outline">Não enviado</Badge>}
                    </li>
                  ))}
                </ul>
              </section>

              {selecionada.observacoes && (
                <section className="space-y-1">
                  <h3 className="font-semibold">Observações e histórico</h3>
                  <p className="whitespace-pre-wrap break-words rounded-md bg-muted/50 p-3 text-sm">{selecionada.observacoes}</p>
                </section>
              )}

              {selecionada.status === "PENDING" ? (
                <OperacoesRematricula renovacao={selecionada} aoSalvar={carregar} />
              ) : (
                <p className="text-sm text-muted-foreground">Esta rematrícula já foi decidida pelo Coordenador e não permite novas operações.</p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
