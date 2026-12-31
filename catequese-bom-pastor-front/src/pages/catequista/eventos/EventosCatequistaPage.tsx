import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, MapPin, Pencil, Plus, Search } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState, ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { BASE_AREA, carregarTurmasDoCatequista, type TurmaCatequista } from "../minhas-turmas/tipos";

type Evento = {
  id: string;
  turmaId: string | null;
  titulo: string;
  descricao: string | null;
  dataEvento: string;
  local: string | null;
  obrigatorio: boolean | null;
  turma: { nome: string } | null;
};
type Aba = "proximos" | "anteriores";
type Tipo = "" | "gerais" | "turmas";
type Formulario = { id: string; turmaId: string; titulo: string; data: string; local: string; descricao: string; obrigatorio: boolean };

const chaveMes = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const rotuloMes = (chave: string) => {
  const [ano, mes] = chave.split("-").map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
};
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit" });
const mesCurto = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const campoDataHora = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const vazio = (turmaId: string): Formulario => ({ id: "", turmaId, titulo: "", data: "", local: "", descricao: "", obrigatorio: false });

/** Eventos da catequese: os gerais da paróquia (só consulta) e os das turmas do catequista (que ele cria e edita). */
export default function EventosCatequistaPage() {
  const { toast } = useToast();
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [turmas, setTurmas] = useState<TurmaCatequista[]>([]);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState<Aba>("proximos");
  const [busca, setBusca] = useState("");
  const [mes, setMes] = useState("");
  const [tipo, setTipo] = useState<Tipo>("");
  const [turmaFiltro, setTurmaFiltro] = useState("");
  const [form, setForm] = useState<Formulario | null>(null);
  const [erroForm, setErroForm] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const [lista, resposta] = await Promise.all([carregarTurmasDoCatequista(api), api.get(`${BASE_AREA}/eventos`)]);
      if (!resposta.ok) throw new Error(`Não foi possível carregar os eventos (${resposta.status}).`);
      setTurmas(lista);
      setEventos(await resposta.json());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os eventos.");
      setEventos((atual) => atual ?? []);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const agora = Date.now();
  const grupos = useMemo(() => {
    const lista = eventos ?? [];
    return {
      proximos: lista.filter((e) => new Date(e.dataEvento).getTime() > agora).sort((a, b) => +new Date(a.dataEvento) - +new Date(b.dataEvento)),
      anteriores: lista.filter((e) => new Date(e.dataEvento).getTime() <= agora).sort((a, b) => +new Date(b.dataEvento) - +new Date(a.dataEvento)),
    };
  }, [eventos, agora]);

  const doMes = (eventos ?? []).filter((e) => chaveMes(e.dataEvento) === chaveMes(new Date().toISOString())).length;
  const obrigatorios = grupos.proximos.filter((e) => e.obrigatorio).length;
  const proximo = grupos.proximos[0];
  const meses = useMemo(() => [...new Set((eventos ?? []).map((e) => chaveMes(e.dataEvento)))].sort().reverse(), [eventos]);

  const lista = grupos[aba].filter((e) => {
    if (tipo === "gerais" && e.turmaId) return false;
    if (tipo === "turmas" && !e.turmaId) return false;
    if (turmaFiltro && e.turmaId !== turmaFiltro) return false;
    if (mes && chaveMes(e.dataEvento) !== mes) return false;
    return `${e.titulo} ${e.local ?? ""}`.toLowerCase().includes(busca.trim().toLowerCase());
  });
  const filtrando = !!(busca || mes || tipo || turmaFiltro);

  function editar(e: Evento) {
    setErroForm("");
    setForm({ id: e.id, turmaId: e.turmaId ?? "", titulo: e.titulo, data: campoDataHora(e.dataEvento), local: e.local ?? "", descricao: e.descricao ?? "", obrigatorio: e.obrigatorio === true });
  }

  async function salvar() {
    if (!form) return;
    setSalvando(true);
    setErroForm("");
    try {
      const corpo = { turmaId: form.turmaId, titulo: form.titulo.trim(), dataEvento: new Date(form.data).toISOString(), descricao: form.descricao, local: form.local, obrigatorio: form.obrigatorio };
      const resposta = form.id ? await api.put(`${BASE_AREA}/eventos/${form.id}`, corpo) : await api.post(`${BASE_AREA}/eventos`, corpo);
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        throw new Error(typeof dados?.message === "string" ? dados.message : `Não foi possível salvar (${resposta.status}).`);
      }
      setForm(null);
      toast({ title: form.id ? "Evento atualizado" : "Evento criado", description: "As alterações foram salvas." });
      await carregar();
    } catch (e) {
      setErroForm(e instanceof Error ? e.message : "Não foi possível salvar o evento.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <DashboardShell items={CATECHIST_NAV_ITEMS} title="Eventos" description="Eventos da paróquia e das suas turmas.">
      <div className="flex justify-end">
        <Button disabled={turmas.length === 0} onClick={() => { setErroForm(""); setForm(vazio(turmas[0]?.id ?? "")); }}>
          <Plus /> Novo evento
        </Button>
      </div>

      {erro && <ErrorState message={erro} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Próximo evento" value={proximo ? new Date(proximo.dataEvento).toLocaleDateString("pt-BR") : "—"} hint={proximo ? proximo.titulo : "Nenhum agendado"} />
        <StatCard label="Eventos no mês" value={doMes} />
        <StatCard label="Presença obrigatória" value={obrigatorios} tone={obrigatorios ? "warning" : "default"} hint="Entre os próximos eventos" />
      </div>

      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="proximos">Próximos ({grupos.proximos.length})</TabsTrigger>
          <TabsTrigger value="anteriores">Anteriores ({grupos.anteriores.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input className="pl-9" placeholder="Buscar por título ou local" aria-label="Buscar evento" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select aria-label="Filtrar por mês" className="h-10 rounded-md border bg-background px-3 text-sm" value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m} value={m}>{rotuloMes(m)}</option>)}
        </select>
        <select aria-label="Filtrar por tipo" className="h-10 rounded-md border bg-background px-3 text-sm" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>
          <option value="">Todos os tipos</option>
          <option value="gerais">Gerais da paróquia</option>
          <option value="turmas">Das minhas turmas</option>
        </select>
        {turmas.length > 1 && (
          <select aria-label="Filtrar por turma" className="h-10 rounded-md border bg-background px-3 text-sm" value={turmaFiltro} onChange={(e) => setTurmaFiltro(e.target.value)}>
            <option value="">Todas as turmas</option>
            {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
        )}
        {filtrando && <Button variant="ghost" size="sm" onClick={() => { setBusca(""); setMes(""); setTipo(""); setTurmaFiltro(""); }}>Limpar filtros</Button>}
      </div>

      {eventos === null ? (
        <LoadingState label="Carregando eventos..." />
      ) : lista.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={filtrando ? "Nenhum evento com esses filtros" : aba === "proximos" ? "Nenhum evento próximo" : "Nenhum evento anterior"}
          description={filtrando ? "Ajuste ou limpe os filtros." : aba === "proximos" ? "Use “Novo evento” para criar um evento da sua turma." : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {lista.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-4">
              <div className="flex w-14 shrink-0 flex-col items-center rounded-md bg-muted py-1 text-center">
                <span className="text-xl font-bold leading-tight">{dia(e.dataEvento)}</span>
                <span className="text-xs uppercase text-muted-foreground">{mesCurto(e.dataEvento)}</span>
              </div>
              <div className="min-w-48 flex-1 space-y-1">
                <p className="font-semibold">{e.titulo}</p>
                <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                  <span>{hora(e.dataEvento)}</span>
                  {e.local && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{e.local}</span>}
                </p>
                {e.descricao && <p className="line-clamp-2 text-sm text-muted-foreground">{e.descricao}</p>}
                <div className="flex flex-wrap gap-1">
                  <Badge variant="outline">{e.turma?.nome ?? "Geral da paróquia"}</Badge>
                  {e.obrigatorio && <Badge variant="secondary">Presença obrigatória</Badge>}
                </div>
              </div>
              {e.turmaId && (
                <Button size="sm" variant="outline" onClick={() => editar(e)}><Pencil /> Editar</Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={form !== null} onOpenChange={(aberto) => !aberto && !salvando && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar evento da turma" : "Novo evento da turma"}</DialogTitle>
            <DialogDescription>O evento aparece para a turma escolhida.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              {erroForm && <ErrorState message={erroForm} />}
              {turmas.length > 1 && (
                <div className="space-y-1">
                  <Label htmlFor="evento-turma">Turma</Label>
                  <select id="evento-turma" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.turmaId} disabled={!!form.id || salvando} onChange={(e) => setForm({ ...form, turmaId: e.target.value })}>
                    {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </select>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="evento-titulo">Título *</Label>
                <Input id="evento-titulo" maxLength={200} value={form.titulo} disabled={salvando} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="evento-data">Data e hora *</Label>
                  <Input id="evento-data" type="datetime-local" value={form.data} disabled={salvando} onChange={(e) => setForm({ ...form, data: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="evento-local">Local</Label>
                  <Input id="evento-local" maxLength={200} value={form.local} disabled={salvando} onChange={(e) => setForm({ ...form, local: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="evento-desc">Descrição</Label>
                <Textarea id="evento-desc" rows={3} maxLength={4000} value={form.descricao} disabled={salvando} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.obrigatorio} disabled={salvando} onChange={(e) => setForm({ ...form, obrigatorio: e.target.checked })} /> Presença obrigatória
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={salvando}>Cancelar</Button>
            <Button onClick={() => void salvar()} disabled={salvando || !form?.titulo.trim() || !form?.data || !form?.turmaId}>{salvando ? "Salvando..." : "Salvar evento"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
