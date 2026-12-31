import { useCallback, useState, type FormEvent } from "react";
import { ExternalLink, Music, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCarregar } from "@/hooks/useCarregar";
import { getPublico, gestaoEnviar, gestaoGet, mensagem, type MusicaPublica } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

type Form = { id: string | null; titulo: string; artista: string; tema: string; descricao: string; youtube: string; etapaIds: string[]; publicada: boolean };
const VAZIO: Form = { id: null, titulo: "", artista: "", tema: "", descricao: "", youtube: "", etapaIds: [], publicada: false };

export default function MusicasGestao() {
  const buscar = useCallback(
    async () => ({
      musicas: await gestaoGet<MusicaPublica[]>("/musicas"),
      etapas: await getPublico<{ id: string; nome: string }[]>("/etapas"),
    }),
    [],
  );
  const { dados, erro, carregando, recarregar } = useCarregar(buscar);
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [erroLista, setErroLista] = useState("");

  function editar(m: MusicaPublica) {
    setErroForm("");
    setForm({ id: m.id, titulo: m.titulo, artista: m.artista, tema: m.tema ?? "", descricao: m.descricao ?? "", youtube: m.youtubeUrl, etapaIds: m.etapas.map((e) => e.id), publicada: !!m.publicada });
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!form || salvando) return;
    setSalvando(true);
    setErroForm("");
    const corpo = { titulo: form.titulo.trim(), artista: form.artista.trim(), tema: form.tema.trim() || undefined, descricao: form.descricao.trim() || undefined, youtube: form.youtube.trim(), etapaIds: form.etapaIds, publicada: form.publicada };
    try {
      if (form.id) await gestaoEnviar("patch", `/musicas/${form.id}`, corpo);
      else await gestaoEnviar("post", "/musicas", corpo);
      setForm(null);
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(m: MusicaPublica) {
    setErroLista("");
    try {
      await gestaoEnviar("patch", `/musicas/${m.id}`, { publicada: !m.publicada });
      recarregar();
    } catch (err) {
      setErroLista(mensagem(err));
    }
  }

  async function remover(m: MusicaPublica) {
    if (!window.confirm(`Remover "${m.titulo}"?`)) return;
    setErroLista("");
    try {
      await gestaoEnviar("delete", `/musicas/${m.id}`);
      recarregar();
    } catch (err) {
      setErroLista(mensagem(err));
    }
  }

  return (
    <GestaoShell title="Músicas" description="Biblioteca pública com links oficiais do YouTube. Não há download nem cópia de arquivos." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      <div className="flex justify-end"><Button onClick={() => { setErroForm(""); setForm({ ...VAZIO }); }}><Plus className="mr-2 h-4 w-4" />Nova música</Button></div>
      {(erro || erroLista) && <ErrorState message={erro || erroLista} />}
      {carregando ? (
        <LoadingState />
      ) : (
        dados &&
        (dados.musicas.length === 0 ? (
          <EmptyState icon={Music} title="Nenhuma música" description="Cadastre a primeira música da biblioteca." />
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead>Música</TableHead><TableHead>Tema</TableHead><TableHead>Etapas</TableHead><TableHead>Situação</TableHead><TableHead><span className="sr-only">Ações</span></TableHead></TableRow></TableHeader>
            <TableBody>
              {dados.musicas.map((m) => (
                <TableRow key={m.id}>
                  <TableCell><p className="font-medium">{m.titulo}</p><p className="text-xs text-muted-foreground">{m.artista}</p></TableCell>
                  <TableCell>{m.tema ?? "—"}</TableCell>
                  <TableCell className="text-xs">{m.etapas.map((e) => e.nome).join(", ") || "Todas"}</TableCell>
                  <TableCell><Badge variant={m.publicada ? "default" : "secondary"}>{m.publicada ? "Publicada" : "Oculta"}</Badge></TableCell>
                  <TableCell className="space-x-1 text-right whitespace-nowrap">
                    <Button variant="ghost" size="icon" asChild><a href={m.youtubeUrl} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${m.titulo} no YouTube`}><ExternalLink className="h-4 w-4" /></a></Button>
                    <Button variant="outline" size="sm" onClick={() => alternar(m)}>{m.publicada ? "Ocultar" : "Publicar"}</Button>
                    <Button variant="ghost" size="icon" onClick={() => editar(m)} aria-label={`Editar ${m.titulo}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => remover(m)} aria-label={`Remover ${m.titulo}`}><Trash2 className="h-4 w-4" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ))
      )}
      <Dialog open={form !== null} onOpenChange={(o) => !o && !salvando && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar música" : "Nova música"}</DialogTitle>
            <DialogDescription>Informe o link do vídeo no YouTube (youtube.com ou youtu.be) ou o ID do vídeo.</DialogDescription>
          </DialogHeader>
          {form && (
            <form onSubmit={salvar} className="space-y-3">
              <div className="space-y-1"><Label htmlFor="m-t">Título</Label><Input id="m-t" required minLength={2} maxLength={160} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="m-a">Artista ou grupo</Label><Input id="m-a" required minLength={2} maxLength={160} value={form.artista} onChange={(e) => setForm({ ...form, artista: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="m-y">Link do YouTube</Label><Input id="m-y" required maxLength={300} value={form.youtube} onChange={(e) => setForm({ ...form, youtube: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." /></div>
              <div className="space-y-1"><Label htmlFor="m-tema">Tema</Label><Input id="m-tema" maxLength={120} value={form.tema} onChange={(e) => setForm({ ...form, tema: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="m-d">Descrição (opcional)</Label><Textarea id="m-d" rows={2} maxLength={1000} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Etapas (nenhuma = todas)</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(dados?.etapas ?? []).map((et) => (
                    <div key={et.id} className="flex items-center gap-2">
                      <Checkbox id={`m-e-${et.id}`} checked={form.etapaIds.includes(et.id)} onCheckedChange={(c) => setForm({ ...form, etapaIds: c === true ? [...form.etapaIds, et.id] : form.etapaIds.filter((x) => x !== et.id) })} />
                      <Label htmlFor={`m-e-${et.id}`}>{et.nome}</Label>
                    </div>
                  ))}
                </div>
              </fieldset>
              <div className="flex items-center gap-2"><Checkbox id="m-p" checked={form.publicada} onCheckedChange={(c) => setForm({ ...form, publicada: c === true })} /><Label htmlFor="m-p">Publicada no portal</Label></div>
              {erroForm && <ErrorState message={erroForm} />}
              <Button type="submit" disabled={salvando} className="w-full">{salvando ? "Salvando..." : "Salvar"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </GestaoShell>
  );
}
