import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { ADMIN_NAV_ITEMS, CATECHIST_NAV_ITEMS, PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { useAuth } from "@/contexts/AuthContext";

type Contact = { id: string; nome: string };
type Message = { id: string; texto: string; lida: boolean; dataEnvio: string | null; recebida: boolean; contato: string };
type MessagePage = { mensagens: Message[]; page: number; total: number };

export default function ParentComunicacao() {
  const { role } = useAuth();
  const { pathname } = useLocation();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [recipient, setRecipient] = useState("");
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (currentPage: number) => {
    const response = await api.get(`${API_ROUTES.comunicacao}/messages?page=${currentPage}`);
    if (!response.ok) throw new Error("Não foi possível carregar as mensagens.");
    const data: MessagePage = await response.json();
    setMessages(data.mensagens);
    setTotal(data.total);
  }, []);

  useEffect(() => {
    let active = true;
    async function initial() {
      try {
        const [response, messageResponse] = await Promise.all([
          api.get(`${API_ROUTES.comunicacao}/recipients`),
          api.get(`${API_ROUTES.comunicacao}/messages?page=${page}`),
        ]);
        if (!response.ok || !messageResponse.ok) throw new Error("Não foi possível carregar a comunicação.");
        const [available, data]: [Contact[], MessagePage] = await Promise.all([response.json(), messageResponse.json()]);
        if (active) { setContacts(available); setMessages(data.mensagens); setTotal(data.total); setError(""); }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally {
        if (active) setLoading(false);
      }
    }
    setLoading(true);
    void initial();
    return () => { active = false; };
  }, [page]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!recipient || !text.trim() || sending) return;
    setSending(true); setError(""); setNotice("");
    try {
      const response = await api.post(`${API_ROUTES.comunicacao}/send`, { destinatarioId: recipient, texto: text.trim() });
      if (!response.ok) throw new Error("Não foi possível enviar a mensagem. Verifique o destinatário e tente novamente.");
      setText(""); setNotice("Mensagem enviada.");
      if (page === 1) {
        try { await load(1); } catch { setError("Mensagem enviada, mas não foi possível atualizar a lista."); }
      } else setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
    } finally { setSending(false); }
  }

  async function markRead(id: string) {
    setError("");
    try {
      const response = await api.patch(`${API_ROUTES.comunicacao}/messages/${encodeURIComponent(id)}/read`);
      if (!response.ok) throw new Error("Não foi possível marcar a mensagem como lida.");
      setMessages((items) => items.map((item) => item.id === id ? { ...item, lida: true } : item));
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
  }

  const parentArea = pathname.startsWith("/pais/");
  const items = parentArea ? PARENT_NAV_ITEMS : role === "admin" ? ADMIN_NAV_ITEMS : CATECHIST_NAV_ITEMS;
  const description = parentArea
    ? "Mensagens com catequistas das turmas dos seus filhos e administradores."
    : "Mensagens com seus contatos autorizados.";
  return <DashboardShell items={items} title="Comunicação" description={description}>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    <Card><CardHeader><CardTitle>Nova mensagem</CardTitle></CardHeader><CardContent>
      <form className="space-y-4" onSubmit={(event) => void send(event)}>
        <div className="space-y-2"><Label htmlFor="destinatario">Destinatário</Label>
          <Select value={recipient} onValueChange={setRecipient} disabled={loading || sending || contacts.length === 0}>
            <SelectTrigger id="destinatario"><SelectValue placeholder="Selecione um destinatário" /></SelectTrigger>
            <SelectContent>{contacts.map((contact) => <SelectItem key={contact.id} value={contact.id}>{contact.nome}</SelectItem>)}</SelectContent>
          </Select>
          {!loading && !error && contacts.length === 0 && <p>Nenhum destinatário disponível.</p>}
        </div>
        <div className="space-y-2"><Label htmlFor="mensagem">Mensagem</Label>
          <Textarea id="mensagem" value={text} onChange={(event) => setText(event.target.value)} maxLength={4000} required disabled={sending} />
        </div>
        <Button type="submit" disabled={sending || !recipient || !text.trim()}>{sending ? "Enviando..." : "Enviar"}</Button>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Mensagens</CardTitle></CardHeader><CardContent className="space-y-3">
      {loading ? <p role="status">Carregando...</p> : messages.length === 0 && !error ? <p>Nenhuma mensagem nesta página.</p> : messages.map((message) =>
        <article key={message.id} className="space-y-2 rounded border p-3">
          <p className="font-medium">{message.recebida ? "De" : "Para"}: {message.contato}{message.recebida && !message.lida ? " — Não lida" : ""}</p>
          {message.dataEnvio && <p className="text-sm text-muted-foreground">{new Date(message.dataEnvio).toLocaleString("pt-BR")}</p>}
          <p className="whitespace-pre-wrap break-words">{message.texto}</p>
          {message.recebida && !message.lida && <Button type="button" variant="outline" size="sm" onClick={() => void markRead(message.id)}>Marcar como lida</Button>}
        </article>)}
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" disabled={loading || page === 1} onClick={() => setPage((value) => value - 1)}>Anterior</Button>
        <span>Página {page}</span>
        <Button type="button" variant="outline" disabled={loading || page * 50 >= total} onClick={() => setPage((value) => value + 1)}>Próxima</Button>
      </div>
    </CardContent></Card>
  </DashboardShell>;
}
