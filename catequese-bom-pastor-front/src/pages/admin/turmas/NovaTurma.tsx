import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { SELECT_CLASS, TURMAS_ADMIN_BASE, useTurmasRota, mensagemDeErro, type Item } from "@/lib/turmasAdmin";

export default function NovaTurma() {
  const rota = useTurmasRota();
  const navigate = useNavigate();
  const [etapas, setEtapas] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nome, setNome] = useState("");
  const [etapaId, setEtapaId] = useState("");
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [horario, setHorario] = useState("");
  const [local, setLocal] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await api.get(`${TURMAS_ADMIN_BASE}/etapas`);
        if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível carregar as etapas"));
        const data: Item[] = await response.json();
        if (active) setEtapas(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Falha de conexão.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await api.post(TURMAS_ADMIN_BASE, { nome: nome.trim(), etapaId, ano: Number(ano), horario, local });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar a turma"));
      const criada: { id: string } = await response.json();
      navigate(rota, { replace: true, state: { criada: { id: criada.id, nome: nome.trim() } } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
      setBusy(false);
    }
  }

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Nova turma" description="Cadastre uma turma. Depois você poderá vincular catequistas e catequizandos.">
    <div><Button asChild variant="ghost" size="sm"><Link to={rota}><ArrowLeft /> Voltar para turmas</Link></Button></div>
    {error && <ErrorState message={error} />}
    {loading ? <LoadingState label="Carregando etapas..." /> : (
      <Card className="max-w-2xl">
        <CardHeader><CardTitle className="text-lg">Dados da turma</CardTitle><CardDescription>Campos marcados com * são obrigatórios.</CardDescription></CardHeader>
        <CardContent>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={enviar}>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="turma-nome">Nome *</Label><Input id="turma-nome" required maxLength={200} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="turma-etapa">Etapa *</Label>
              <select id="turma-etapa" required className={SELECT_CLASS} value={etapaId} onChange={(e) => setEtapaId(e.target.value)}>
                <option value="">Selecione</option>{etapas.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
              {etapas.length === 0 && <p className="text-xs text-destructive">Não há etapas ativas cadastradas.</p>}
            </div>
            <div className="space-y-2"><Label htmlFor="turma-ano">Ano *</Label><Input id="turma-ano" required type="number" min={1900} max={9999} value={ano} onChange={(e) => setAno(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="turma-horario">Horário</Label><Input id="turma-horario" maxLength={200} value={horario} onChange={(e) => setHorario(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="turma-local">Local</Label><Input id="turma-local" maxLength={200} value={local} onChange={(e) => setLocal(e.target.value)} /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy || etapas.length === 0}>{busy ? "Salvando..." : "Salvar turma"}</Button>
              <Button asChild type="button" variant="outline"><Link to={rota}>Cancelar</Link></Button>
            </div>
          </form>
        </CardContent>
      </Card>
    )}
  </DashboardShell>;
}
