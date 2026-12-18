import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

type Item = { id: string; nome: string };
type Turma = Item & { ano: number; etapa: { nome: string }; catequistas: Item[]; catequizandos: Item[] };
const base = "/api/administracao/turmas";

export default function AdministrarTurmas() {
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [etapas, setEtapas] = useState<Item[]>([]);
  const [catequistas, setCatequistas] = useState<Item[]>([]);
  const [alunos, setAlunos] = useState<Item[]>([]);
  const [nome, setNome] = useState("");
  const [etapaId, setEtapaId] = useState("");
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [horario, setHorario] = useState("");
  const [local, setLocal] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [catequistaId, setCatequistaId] = useState("");
  const [alunoId, setAlunoId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const responses = await Promise.all([
      api.get(base), api.get(`${base}/etapas`), api.get("/api/administracao/conteudos/catequistas"), api.get(`${base}/catequizandos-disponiveis`),
    ]);
    if (responses.some((response) => !response.ok)) throw new Error("Não foi possível carregar turmas e vínculos.");
    const [classes, stages, teachers, students]: [Turma[], Item[], Item[], Item[]] = await Promise.all([
      responses[0].json(), responses[1].json(), responses[2].json(), responses[3].json(),
    ]);
    setTurmas(classes); setEtapas(stages); setCatequistas(teachers); setAlunos(students);
  }, []);
  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => setLoading(false));
  }, [load]);
  async function save(path: string, value: object, message: string, reset: () => void) {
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
  const selected = turmas.find((turma) => turma.id === turmaId);
  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Cadastro e vínculos de turmas" description="Cadastre turmas e associe catequistas e catequizandos sem turma.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading ? <p role="status">Carregando...</p> : <>
      <Card><CardHeader><CardTitle>Nova turma</CardTitle></CardHeader><CardContent>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          void save("", { nome: nome.trim(), etapaId, ano: Number(ano), horario, local }, "Turma cadastrada.", () => { setNome(""); setHorario(""); setLocal(""); });
        }}>
          <Label>Nome<Input required maxLength={200} value={nome} onChange={(e) => setNome(e.target.value)} /></Label>
          <Label>Etapa<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={etapaId} onChange={(e) => setEtapaId(e.target.value)}>
            <option value="">Selecione</option>{etapas.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
          </select></Label>
          <Label>Ano<Input required type="number" min={1900} max={9999} value={ano} onChange={(e) => setAno(e.target.value)} /></Label>
          <Label>Horário<Input maxLength={200} value={horario} onChange={(e) => setHorario(e.target.value)} /></Label>
          <Label>Local<Input maxLength={200} value={local} onChange={(e) => setLocal(e.target.value)} /></Label>
          <Button disabled={busy || !etapas.length}>Cadastrar turma</Button>
        </form>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Vínculos</CardTitle></CardHeader><CardContent className="space-y-4">
        <Label>Turma<select className="flex h-10 w-full rounded-md border bg-background px-3" value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
          <option value="">Selecione</option>{turmas.map((item) => <option key={item.id} value={item.id}>{item.nome} — {item.ano} — {item.etapa.nome} (#{item.id})</option>)}
        </select></Label>
        {selected && <>
          <p>Catequistas: {selected.catequistas.map((item) => item.nome).join(", ") || "nenhum"}.</p>
          <p>Catequizandos: {selected.catequizandos.map((item) => item.nome).join(", ") || "nenhum"}.</p>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void save(`/${turmaId}/catequistas`, { catequistaId }, "Catequista vinculado.", () => setCatequistaId("")); }}>
            <Label>Catequista<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={catequistaId} onChange={(e) => setCatequistaId(e.target.value)}>
              <option value="">Selecione</option>{catequistas.map((item) => <option key={item.id} value={item.id}>{item.nome} (#{item.id})</option>)}
            </select></Label><Button disabled={busy || !catequistas.length}>Vincular catequista</Button>
          </form>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void save(`/${turmaId}/catequizandos`, { catequizandoId: alunoId }, "Catequizando vinculado.", () => setAlunoId("")); }}>
            <Label>Catequizando sem turma<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={alunoId} onChange={(e) => setAlunoId(e.target.value)}>
              <option value="">Selecione</option>{alunos.map((item) => <option key={item.id} value={item.id}>{item.nome} (#{item.id})</option>)}
            </select></Label><Button disabled={busy || !alunos.length}>Vincular catequizando</Button>
          </form>
          <p className="text-sm text-muted-foreground">Transferências entre turmas não estão disponíveis nesta versão.</p>
        </>}
      </CardContent></Card>
    </>}
  </DashboardShell>;
}
