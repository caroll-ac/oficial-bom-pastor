import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Eye, Inbox, MailCheck, Plus, Search, Send } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { MENSAGENS_POR_PAGINA, areaComunicacao, contarNaoLidas, formatarDataHora, listarMensagens, marcarComoLida, type Mensagem } from "@/lib/comunicacao";

export default function CentralComunicacao() {
  const { role } = useAuth();
  const { pathname, state } = useLocation();
  const { base, items, descricao } = areaComunicacao(pathname, role);
  const enviada = Boolean((state as { enviada?: boolean } | null)?.enviada);
  const [aba, setAba] = useState<"recebidas" | "enviadas">(enviada ? "enviadas" : "recebidas");
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [naoLidas, setNaoLidas] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const [aberta, setAberta] = useState<Mensagem | null>(null);

  const carregar = useCallback(async (p: number) => {
    const [dados, pendentes] = await Promise.all([listarMensagens(p), contarNaoLidas()]);
    setMensagens(dados.mensagens); setTotal(dados.total); setNaoLidas(pendentes);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    carregar(pagina)
      .then(() => active && setError(""))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "Falha de conexão."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [pagina, carregar]);

  const daAba = useMemo(() => mensagens.filter((m) => (aba === "recebidas" ? m.recebida : !m.recebida)), [mensagens, aba]);
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return daAba.filter((m) => (!soNaoLidas || (m.recebida && !m.lida)) && (!termo || m.contato.toLowerCase().includes(termo) || m.texto.toLowerCase().includes(termo)));
  }, [daAba, busca, soNaoLidas]);

  const atualizarLida = (id: string) => {
    setMensagens((lista) => lista.map((m) => (m.id === id ? { ...m, lida: true } : m)));
    setNaoLidas((n) => (n && n > 0 ? n - 1 : n));
  };
  async function marcarLida(id: string) {
    setError("");
    try { await marcarComoLida(id); atualizarLida(id); }
    catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
  }
  async function visualizar(mensagem: Mensagem) {
    setAberta(mensagem);
    if (mensagem.recebida && !mensagem.lida) {
      try { await marcarComoLida(mensagem.id); atualizarLida(mensagem.id); setAberta({ ...mensagem, lida: true }); } catch { /* a leitura continua disponível; a marcação pode ser repetida na lista */ }
    }
  }

  const totalPaginas = Math.max(1, Math.ceil(total / MENSAGENS_POR_PAGINA));
  const nova = <Button asChild><Link to={`${base}/nova`}><Plus /> Nova mensagem</Link></Button>;

  return <DashboardShell items={items} title="Comunicação" description={descricao}>
    {enviada && <SuccessState message="Mensagem enviada." />}
    {error && <ErrorState message={error} />}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Tabs value={aba} onValueChange={(v) => { setAba(v as "recebidas" | "enviadas"); setSoNaoLidas(false); }}>
        <TabsList>
          <TabsTrigger value="recebidas"><Inbox className="mr-2 h-4 w-4" />Caixa de entrada{naoLidas ? <Badge className="ml-2" variant="destructive">{naoLidas}</Badge> : null}</TabsTrigger>
          <TabsTrigger value="enviadas"><Send className="mr-2 h-4 w-4" />Enviadas</TabsTrigger>
        </TabsList>
      </Tabs>
      {nova}
    </div>

    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[14rem] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input className="pl-9" type="search" placeholder="Buscar nesta página por contato ou texto" aria-label="Buscar mensagens" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {aba === "recebidas" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={soNaoLidas} onChange={(e) => setSoNaoLidas(e.target.checked)} />Somente não lidas</label>}
    </div>

    {loading ? <LoadingState label="Carregando mensagens..." /> : !error && (visiveis.length === 0 ? (
      <EmptyState icon={aba === "recebidas" ? Inbox : Send}
        title={busca || soNaoLidas ? "Nenhuma mensagem encontrada" : aba === "recebidas" ? "Sua caixa de entrada está vazia" : "Nenhuma mensagem enviada"}
        description={busca || soNaoLidas ? "Nenhuma mensagem desta página corresponde à busca ou ao filtro." : aba === "recebidas" ? "As mensagens que você receber aparecerão aqui." : "Use “Nova mensagem” para começar uma conversa."}
        action={aba === "enviadas" && !busca ? nova : undefined} />
    ) : (
      <Card><CardContent className="divide-y p-0">
        {visiveis.map((m) => {
          const naoLida = m.recebida && !m.lida;
          return <div key={m.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={naoLida ? "font-semibold" : "font-medium"}>{m.recebida ? "De" : "Para"}: {m.contato}</span>
                {naoLida && <Badge variant="destructive">Não lida</Badge>}
              </div>
              <p className={`line-clamp-1 break-words text-sm ${naoLida ? "" : "text-muted-foreground"}`}>{m.texto}</p>
            </div>
            <time className="shrink-0 text-xs text-muted-foreground" dateTime={m.dataEnvio ?? undefined}>{formatarDataHora(m.dataEnvio)}</time>
            <div className="flex shrink-0 gap-2">
              {naoLida && <Button size="sm" variant="ghost" onClick={() => void marcarLida(m.id)} aria-label="Marcar como lida"><MailCheck /></Button>}
              <Button size="sm" variant="outline" onClick={() => void visualizar(m)} aria-label={`Visualizar mensagem de ${m.contato}`}><Eye /> <span className="hidden sm:inline">Visualizar</span></Button>
            </div>
          </div>;
        })}
      </CardContent></Card>
    ))}

    {!loading && !error && total > 0 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>{total} mensagem(ns) no total, entre recebidas e enviadas</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={pagina === 1} onClick={() => setPagina((v) => v - 1)}>Anterior</Button>
        <span>Página {pagina} de {totalPaginas}</span>
        <Button size="sm" variant="outline" disabled={pagina >= totalPaginas} onClick={() => setPagina((v) => v + 1)}>Próxima</Button>
      </div>
    </div>}

    <Dialog open={aberta !== null} onOpenChange={(open) => { if (!open) setAberta(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mensagem</DialogTitle>
          <DialogDescription>{formatarDataHora(aberta?.dataEnvio ?? null)}</DialogDescription>
        </DialogHeader>
        {aberta && <div className="space-y-3 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            <div><p className="text-muted-foreground">Remetente</p><p className="font-medium">{aberta.recebida ? aberta.contato : "Você"}</p></div>
            <div><p className="text-muted-foreground">Destinatário</p><p className="font-medium">{aberta.recebida ? "Você" : aberta.contato}</p></div>
          </div>
          <div><p className="text-muted-foreground">Mensagem</p><p className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-3">{aberta.texto}</p></div>
        </div>}
      </DialogContent>
    </Dialog>
  </DashboardShell>;
}
