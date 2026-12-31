import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { CATECHIST_NAV_ITEMS } from "@/lib/sidebarNavItems";

const base = "/api/area-catequista";
type Aluno = { id: string; nome: string; dataNascimento: string; telefoneEmergencia: string | null; situacao: string | null };
type Turma = { id: string; nome: string; ano: number; horario: string | null; local: string | null; ativa: boolean | null; etapa: { nome: string }; catequizandos: Aluno[] };
type Conteudo = { id: string; titulo: string; descricao: string | null; materiais: { id: string; titulo: string; categoria: string | null; arquivoRegistrado: boolean }[] };
type Evento = { id: string; turmaId: string | null; titulo: string; descricao: string | null; dataEvento: string; local: string | null; obrigatorio: boolean | null; turma: { nome: string } | null };
type Encontro = { id: string; turmaId: string; data: string; tema: string | null; observacoes: string | null; turma: { nome: string }; conteudo: { titulo: string }; frequencias: { catequizandoId: string; status: string }[] };
type Section = "dashboard" | "turmas" | "materiais" | "eventos" | "frequencia" | "historico";
type Data = { turmas: Turma[]; materiais: Conteudo[]; eventos: Evento[]; encontros: Encontro[] };

async function request<T>(path: string): Promise<T> {
  const response = await api.get(`${base}${path}`);
  if (!response.ok) throw new Error(`Não foi possível carregar ${path.slice(1)} (${response.status}).`);
  return response.json();
}

async function fetchData(section: Section): Promise<Data> {
  const [turmas, materiais, eventos, encontros] = await Promise.all([
    section !== "materiais" ? request<Turma[]>("/turmas") : Promise.resolve([]),
    section === "materiais" || section === "frequencia" ? request<Conteudo[]>("/materiais") : Promise.resolve([]),
    section === "eventos" ? request<Evento[]>("/eventos") : Promise.resolve([]),
    section === "dashboard" || section === "frequencia" || section === "historico" ? request<Encontro[]>("/encontros") : Promise.resolve([]),
  ]);
  return { turmas, materiais, eventos, encontros };
}

async function write(path: string, value: object, method: "post" | "put" = "post") {
  const response = await api[method](`${base}${path}`, value);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.message === "string" ? body.message : `Não foi possível salvar (${response.status}).`);
  }
}

function localInput(date: string) {
  const value = new Date(date);
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function displayDate(date: string) { return new Date(date).toLocaleString("pt-BR"); }

function AbrirMaterial({ id }: { id: string }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true); setError(""); setUrl("");
    try {
      const result = await request<{ url: string }>(`/materiais/${id}/arquivo`);
      setUrl(result.url);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível consultar o arquivo."); }
    finally { setLoading(false); }
  }
  return <div className="space-y-1">
    <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>{loading ? "Consultando..." : "Consultar arquivo"}</Button>
    {url && <p><a className="text-primary underline" href={url} target="_blank" rel="noopener noreferrer">Abrir arquivo (link temporário)</a></p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </div>;
}

export default function AreaCatequista({ section }: { section: Section }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [classId, setClassId] = useState("");
  const [contentId, setContentId] = useState("");
  const [date, setDate] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [eventId, setEventId] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventPlace, setEventPlace] = useState("");
  const [required, setRequired] = useState(true);
  const [meetingId, setMeetingId] = useState("");
  const [attendance, setAttendance] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const result = await fetchData(section);
    setData(result);
  }, [section]);

  useEffect(() => {
    let active = true;
    setLoading(true); setData(null); setError(""); setNotice("");
    setClassId(""); setMeetingId(""); setEventId(""); setAttendance({});
    async function initial() {
      try {
        const result = await fetchData(section);
        if (active) setData(result);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally { if (active) setLoading(false); }
    }
    void initial();
    return () => { active = false; };
  }, [section]);

  async function save(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(success);
      try { await load(); } catch { setError("Alteração salva, mas não foi possível atualizar a lista. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }

  function chooseMeeting(id: string) {
    setMeetingId(id);
    const meeting = data?.encontros.find((item) => item.id === id);
    setAttendance(Object.fromEntries((meeting?.frequencias ?? []).map((item) => [item.catequizandoId, item.status])));
  }
  const selectedMeeting = data?.encontros.find((item) => item.id === meetingId);
  const selectedClass = data?.turmas.find((item) => item.id === selectedMeeting?.turmaId);
  const title: Record<Section, string> = { dashboard: "Área do catequista", turmas: "Minhas turmas", materiais: "Materiais", eventos: "Cronograma", frequencia: "Encontros e frequência", historico: "Histórico" };
  const classSelect = <select className="flex h-10 w-full rounded-md border bg-background px-3" required value={classId} onChange={(e) => setClassId(e.target.value)} disabled={busy || Boolean(eventId)}>
    <option value="">Selecione uma turma</option>{data?.turmas.map((item) => <option key={item.id} value={item.id}>{item.nome} — {item.ano}</option>)}
  </select>;
  function resetEvent() { setEventId(""); setEventTitle(""); setEventDate(""); setEventDescription(""); setEventPlace(""); setRequired(true); setClassId(""); }

  return <DashboardShell items={CATECHIST_NAV_ITEMS} title={title[section]} description="Dados das turmas atualmente vinculadas à sua conta.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading ? <p role="status">Carregando...</p> : data && <>
      {section === "dashboard" && <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader><CardTitle>Turmas vinculadas</CardTitle></CardHeader><CardContent><p>{data.turmas.length} turma(s), {data.turmas.reduce((sum, item) => sum + item.catequizandos.length, 0)} catequizando(s).</p><Button asChild variant="link"><Link to="/catequista/minhas-turmas">Consultar turmas</Link></Button></CardContent></Card>
        <Card><CardHeader><CardTitle>Encontros</CardTitle></CardHeader><CardContent><p>{data.encontros.length} encontro(s) registrado(s).</p><Button asChild variant="link"><Link to="/catequista/registrar-frequencia">Abrir frequência</Link></Button></CardContent></Card>
      </div>}
      {section === "turmas" && (data.turmas.length === 0 ? <p>Nenhuma turma vinculada à sua conta.</p> : data.turmas.map((turma) =>
        <Card key={turma.id}><CardHeader><CardTitle>{turma.nome} — {turma.ano}</CardTitle></CardHeader><CardContent className="space-y-2">
          <p>Etapa: {turma.etapa.nome} · Horário: {turma.horario || "Não informado"} · Local: {turma.local || "Não informado"}</p>
          <h3 className="font-semibold">Catequizandos</h3>
          {turma.catequizandos.length === 0 ? <p>Nenhum catequizando vinculado.</p> : turma.catequizandos.map((aluno) => <div key={aluno.id} className="rounded border p-3">
            <p className="font-medium">{aluno.nome}</p>
            <p>Nascimento: {new Date(aluno.dataNascimento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</p>
            {aluno.telefoneEmergencia && <p>Emergência: {aluno.telefoneEmergencia}</p>}
            {aluno.situacao && <p>Situação: {aluno.situacao}</p>}
          </div>)}
        </CardContent></Card>))}
      {section === "materiais" && (data.materiais.length === 0 ? <p>Nenhum conteúdo liberado para sua conta.</p> : data.materiais.map((content) =>
        <Card key={content.id}><CardHeader><CardTitle>{content.titulo}</CardTitle></CardHeader><CardContent className="space-y-2">
          {content.descricao && <p>{content.descricao}</p>}
          {content.materiais.length === 0 ? <p>Nenhum material de apoio registrado.</p> : content.materiais.map((material) => <div key={material.id} className="space-y-2 rounded border p-3"><p>{material.titulo}{material.categoria && ` — ${material.categoria}`}</p>{material.arquivoRegistrado ? <AbrirMaterial id={material.id} /> : <p>Sem arquivo registrado.</p>}</div>)}
        </CardContent></Card>))}
      {section === "eventos" && <>
        <Card><CardHeader><CardTitle>{eventId ? "Editar evento da turma" : "Novo evento da turma"}</CardTitle></CardHeader><CardContent>
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            void save(async () => {
              await write(eventId ? `/eventos/${eventId}` : "/eventos", { turmaId: classId, titulo: eventTitle.trim(), dataEvento: new Date(eventDate).toISOString(), descricao: eventDescription, local: eventPlace, obrigatorio: required }, eventId ? "put" : "post");
              resetEvent();
            }, "Evento salvo.");
          }}>
            <Label>Turma{classSelect}</Label>
            <Label>Título<Input required maxLength={200} value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} /></Label>
            <Label>Data e hora<Input type="datetime-local" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} /></Label>
            <Label>Local<Input maxLength={200} value={eventPlace} onChange={(e) => setEventPlace(e.target.value)} /></Label>
            <Label>Descrição<Textarea maxLength={4000} value={eventDescription} onChange={(e) => setEventDescription(e.target.value)} /></Label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} /> Presença obrigatória</label>
            <div className="flex gap-2"><Button disabled={busy || !data.turmas.length}>Salvar evento</Button>{eventId && <Button type="button" variant="outline" onClick={resetEvent}>Cancelar edição</Button>}</div>
          </form>
        </CardContent></Card>
        {data.eventos.length === 0 ? <p>Nenhum evento disponível.</p> : data.eventos.map((event) => <Card key={event.id}><CardHeader><CardTitle>{event.titulo}</CardTitle></CardHeader><CardContent className="space-y-2">
          <p>{displayDate(event.dataEvento)} · {event.turma?.nome || "Evento geral"}{event.local && ` · ${event.local}`}</p>
          {event.descricao && <p>{event.descricao}</p>}{event.obrigatorio && <p>Presença obrigatória</p>}
          {event.turmaId && <Button variant="outline" onClick={() => { setEventId(event.id); setClassId(event.turmaId || ""); setEventTitle(event.titulo); setEventDate(localInput(event.dataEvento)); setEventDescription(event.descricao || ""); setEventPlace(event.local || ""); setRequired(event.obrigatorio === true); }}>Editar</Button>}
        </CardContent></Card>)}
      </>}
      {section === "frequencia" && <>
        <Card><CardHeader><CardTitle>Criar encontro</CardTitle></CardHeader><CardContent>
          {data.materiais.length === 0 && <p className="mb-3">É necessário um conteúdo liberado para criar encontros. Solicite a liberação à administração.</p>}
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            void save(async () => { await write("/encontros", { turmaId: classId, conteudoId: contentId, data: new Date(date).toISOString(), tema: topic, observacoes: notes }); setDate(""); setTopic(""); setNotes(""); }, "Encontro criado.");
          }}>
            <Label>Turma{classSelect}</Label>
            <Label>Conteúdo<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={contentId} onChange={(e) => setContentId(e.target.value)}>
              <option value="">Selecione um conteúdo liberado</option>{data.materiais.map((item) => <option key={item.id} value={item.id}>{item.titulo}</option>)}
            </select></Label>
            <Label>Data e hora<Input type="datetime-local" required value={date} onChange={(e) => setDate(e.target.value)} /></Label>
            <Label>Tema<Input maxLength={200} value={topic} onChange={(e) => setTopic(e.target.value)} /></Label>
            <Label>Observações<Textarea maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Label>
            <Button disabled={busy || !data.materiais.length || !data.turmas.length}>Criar encontro</Button>
          </form>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Registrar frequência</CardTitle></CardHeader><CardContent className="space-y-3">
          <Label>Encontro<select className="flex h-10 w-full rounded-md border bg-background px-3" value={meetingId} onChange={(e) => chooseMeeting(e.target.value)}>
            <option value="">Selecione um encontro</option>{data.encontros.map((item) => <option key={item.id} value={item.id}>{item.turma.nome} — {displayDate(item.data)} — {item.tema || item.conteudo.titulo}</option>)}
          </select></Label>
          {selectedMeeting && selectedClass && <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            void save(() => write(`/encontros/${meetingId}/frequencia`, { presencas: selectedClass.catequizandos.map((student) => ({ catequizandoId: student.id, status: attendance[student.id] })) }, "put"), "Frequência salva.");
          }}>
            {selectedClass.catequizandos.length === 0 ? <p>Nenhum catequizando atualmente na turma.</p> : selectedClass.catequizandos.map((student) => <label key={student.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3">{student.nome}
              <select required className="rounded border bg-background p-2" value={attendance[student.id] || ""} onChange={(e) => setAttendance((current) => ({ ...current, [student.id]: e.target.value }))}>
                <option value="">Não registrado</option><option value="PRESENTE">Presente</option><option value="AUSENTE">Ausente</option>
              </select>
            </label>)}
            <Button disabled={busy || !selectedClass.catequizandos.length}>Salvar frequência</Button>
          </form>}
        </CardContent></Card>
      </>}
      {section === "historico" && (data.encontros.length === 0 ? <p>Nenhum encontro registrado nas suas turmas atuais.</p> : data.encontros.map((meeting) => {
        const turma = data.turmas.find((item) => item.id === meeting.turmaId);
        return <Card key={meeting.id}><CardHeader><CardTitle>{meeting.tema || meeting.conteudo.titulo}</CardTitle></CardHeader><CardContent className="space-y-2">
          <p>{meeting.turma.nome} · {displayDate(meeting.data)} · Conteúdo: {meeting.conteudo.titulo}</p>
          {meeting.observacoes && <p className="whitespace-pre-wrap">{meeting.observacoes}</p>}
          {turma?.catequizandos.map((student) => <p key={student.id}>{student.nome}: {meeting.frequencias.find((f) => f.catequizandoId === student.id)?.status || "Não registrado"}</p>)}
        </CardContent></Card>;
      }))}
    </>}
  </DashboardShell>;
}
