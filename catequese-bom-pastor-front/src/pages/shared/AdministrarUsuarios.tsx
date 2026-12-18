import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";

const equipe = ["ADMINISTRADOR", "COORDENADOR", "SECRETARIA", "CATEQUISTA"] as const;
type Perfil = typeof equipe[number];
type Usuario = { id: string; nome: string; email: string; telefone: string | null; ativo: boolean | null; primeiroAcesso: boolean; perfis: string[] };
const base = "/api/administracao/usuarios";

export default function AdministrarUsuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [selecionado, setSelecionado] = useState("");
  const [acessos, setAcessos] = useState<Perfil[]>([]);
  const [ativo, setAtivo] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    const response = await api.get(base);
    if (!response.ok) throw new Error(`Não foi possível carregar usuários (${response.status}).`);
    setUsuarios(await response.json());
  }, []);
  useEffect(() => {
    void load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Falha de conexão.")).finally(() => setLoading(false));
  }, [load]);
  function toggle(value: Perfil, setter: React.Dispatch<React.SetStateAction<Perfil[]>>) {
    setter((items) => items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);
  }
  async function save(path: string, method: "post" | "patch", data: object | undefined, success: (value: { emailEnviado?: boolean }) => string, reset: () => void) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await api[method](`${base}${path}`, data);
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof payload?.message === "string" ? payload.message : `Não foi possível salvar (${response.status}).`);
      reset(); setNotice(success(payload ?? {}));
      try { await load(); } catch { setError("Operação concluída, mas não foi possível atualizar a lista. Recarregue a página."); }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha de conexão."); }
    finally { setBusy(false); }
  }
  const user = usuarios.find((item) => item.id === selecionado);
  const message = (result: { emailEnviado?: boolean }) => result.emailEnviado ? "Convite enviado." : "O convite não foi enviado. Consulte os logs e tente reenviar.";
  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Usuários e perfis" description="Gerencie acessos da equipe e consulte contas existentes.">
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading ? <p role="status">Carregando...</p> : <>
      <Card><CardHeader><CardTitle>Criar conta da equipe</CardTitle></CardHeader><CardContent>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          void save("", "post", { nome: nome.trim(), email: email.trim(), telefone, perfis }, message, () => { setNome(""); setEmail(""); setTelefone(""); setPerfis([]); });
        }}>
          <Label>Nome<Input required minLength={2} maxLength={150} value={nome} onChange={(e) => setNome(e.target.value)} /></Label>
          <Label>E-mail<Input required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></Label>
          <Label>Telefone<Input maxLength={20} value={telefone} onChange={(e) => setTelefone(e.target.value)} /></Label>
          <fieldset><legend>Perfis de equipe</legend>{equipe.map((perfil) => <label key={perfil} className="mr-4 inline-flex items-center gap-2"><input type="checkbox" checked={perfis.includes(perfil)} onChange={() => toggle(perfil, setPerfis)} />{perfil}</label>)}</fieldset>
          <p className="text-sm text-muted-foreground">A senha é definida pelo convite de primeiro acesso. Contas de responsável continuam pelo fluxo de matrícula.</p>
          <Button disabled={busy || perfis.length === 0}>Criar e enviar convite</Button>
        </form>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Consultar e alterar acesso</CardTitle></CardHeader><CardContent className="space-y-3">
        <Label>Usuário<select className="flex h-10 w-full rounded-md border bg-background px-3" value={selecionado} onChange={(event) => {
          const id = event.target.value, item = usuarios.find((entry) => entry.id === id);
          setSelecionado(id); setAtivo(item?.ativo === true); setAcessos(equipe.filter((perfil) => item?.perfis.includes(perfil)));
        }}><option value="">Selecione</option>{usuarios.map((item) => <option key={item.id} value={item.id}>{item.nome} — {item.email} (#{item.id})</option>)}</select></Label>
        {user && <>
          <p>{user.email} · {user.primeiroAcesso ? "Primeiro acesso pendente" : "Conta já ativada"}</p>
          {user.perfis.includes("RESPONSAVEL") && <p>O perfil RESPONSAVEL é mantido pelo fluxo de matrícula e não é alterado aqui.</p>}
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault(); void save(`/${user.id}/acesso`, "patch", { ativo, perfis: acessos }, () => "Acesso atualizado.", () => {});
          }}>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Conta ativa</label>
            <fieldset><legend>Perfis de equipe</legend>{equipe.map((perfil) => <label key={perfil} className="mr-4 inline-flex items-center gap-2"><input type="checkbox" checked={acessos.includes(perfil)} onChange={() => toggle(perfil, setAcessos)} />{perfil}</label>)}</fieldset>
            <Button disabled={busy}>Salvar acesso</Button>
          </form>
          {user.primeiroAcesso && user.ativo && <Button variant="outline" disabled={busy} onClick={() => void save(`/${user.id}/convite`, "post", undefined, message, () => {})}>Reenviar convite</Button>}
        </>}
      </CardContent></Card>
    </>}
  </DashboardShell>;
}
