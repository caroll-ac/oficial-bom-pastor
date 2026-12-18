import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Teacher = { id: string; nome: string };
type Content = { id: string; titulo: string; descricao: string | null; liberacoes: Teacher[] };
const base = "/api/administracao/conteudos";

export default function AdministrarConteudos() {
  const [contents, setContents] = useState<Content[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentId, setContentId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [materialTitle, setMaterialTitle] = useState("");
  const [category, setCategory] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [contentResponse, teacherResponse] = await Promise.all([api.get(base), api.get(`${base}/catequistas`)]);
    if (!contentResponse.ok || !teacherResponse.ok) throw new Error("Não foi possível carregar conteúdos e catequistas.");
    const [nextContents, nextTeachers]: [Content[], Teacher[]] = await Promise.all([contentResponse.json(), teacherResponse.json()]);
    setContents(nextContents); setTeachers(nextTeachers);
  }, []);
  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => setLoading(false));
  }, [load]);

  async function save(path: string, value: object | FormData, message: string, reset: () => void) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await api.post(`${base}${path}`, value);
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(typeof body?.message === "string" ? body.message : `Não foi possível salvar (${response.status}).`);
      }
      reset(); setNotice(message);
      try { await load(); } catch { setError("Alteração salva, mas não foi possível atualizar a lista. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }
  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Conteúdos catequéticos" description="Cadastre conteúdos, adicione arquivos e libere acesso aos catequistas.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading ? <p role="status">Carregando...</p> : <>
      <Card><CardHeader><CardTitle>Novo conteúdo</CardTitle></CardHeader><CardContent>
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save("", { titulo: title.trim(), descricao: description }, "Conteúdo cadastrado.", () => { setTitle(""); setDescription(""); }); }}>
          <Label>Título<Input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Label>
          <Label>Descrição<Textarea maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} /></Label>
          <Button disabled={busy}>Cadastrar</Button>
        </form>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Selecionar conteúdo</CardTitle></CardHeader><CardContent>
        <select aria-label="Conteúdo" className="flex h-10 w-full rounded-md border bg-background px-3" value={contentId} onChange={(e) => setContentId(e.target.value)}>
          <option value="">Selecione</option>{contents.map((item) => <option key={item.id} value={item.id}>{item.titulo}</option>)}
        </select>
        {contentId && <p className="mt-3">Liberado para: {contents.find((item) => item.id === contentId)?.liberacoes.map((item) => item.nome).join(", ") || "ninguém"}</p>}
      </CardContent></Card>
      {contentId && <>
        <Card><CardHeader><CardTitle>Liberar para catequista</CardTitle></CardHeader><CardContent>
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(`/${contentId}/liberacoes`, { catequistaId: teacherId }, "Conteúdo liberado.", () => setTeacherId("")); }}>
            <Label>Catequista<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">Selecione</option>{teachers.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </select></Label><Button disabled={busy || !teachers.length}>Liberar</Button>
          </form>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Adicionar material de apoio</CardTitle></CardHeader><CardContent>
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (!file) { setError("Selecione um arquivo."); return; }
            const form = new FormData(); form.append("titulo", materialTitle.trim()); form.append("categoria", category); form.append("arquivo", file);
            void save(`/${contentId}/materiais`, form, "Material enviado.", () => { setMaterialTitle(""); setCategory(""); setFile(null); setFileKey((current) => current + 1); });
          }}>
            <Label>Título<Input required maxLength={200} value={materialTitle} onChange={(e) => setMaterialTitle(e.target.value)} /></Label>
            <Label>Categoria<Input maxLength={100} value={category} onChange={(e) => setCategory(e.target.value)} /></Label>
            <Label>Arquivo (PDF, JPG, PNG ou WEBP; até 5 MB)<Input key={fileKey} required type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Label>
            <Button disabled={busy}>Enviar material</Button>
          </form>
        </CardContent></Card>
      </>}
    </>}
  </DashboardShell>;
}
