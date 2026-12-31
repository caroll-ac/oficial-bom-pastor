import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ADMIN_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { mensagemDeErro } from "@/lib/turmasAdmin";
import { PERFIS_EQUIPE, USUARIOS_ADMIN_BASE, USUARIOS_ADMIN_ROTA, mensagemConvite, rotuloPerfil, type PerfilEquipe } from "@/lib/usuariosAdmin";

export default function NovoUsuario() {
  const navigate = useNavigate();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [perfis, setPerfis] = useState<PerfilEquipe[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const alternar = (perfil: PerfilEquipe) => setPerfis((atuais) => atuais.includes(perfil) ? atuais.filter((p) => p !== perfil) : [...atuais, perfil]);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await api.post(USUARIOS_ADMIN_BASE, { nome: nome.trim(), email: email.trim(), telefone, perfis });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível criar a conta"));
      const resultado: { id?: string | number; emailEnviado?: boolean } = await response.json().catch(() => ({}));
      navigate(USUARIOS_ADMIN_ROTA, { replace: true, state: { criado: { id: String(resultado.id ?? ""), nome: nome.trim(), mensagem: mensagemConvite(resultado), enviado: Boolean(resultado.emailEnviado) } } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de conexão.");
      setBusy(false);
    }
  }

  return <DashboardShell items={ADMIN_NAV_ITEMS} title="Novo usuário" description="Cadastre uma conta da equipe. A senha é definida pelo convite de primeiro acesso.">
    <div><Button asChild variant="ghost" size="sm"><Link to={USUARIOS_ADMIN_ROTA}><ArrowLeft /> Voltar para usuários</Link></Button></div>
    {error && <ErrorState message={error} />}
    <Card className="max-w-2xl">
      <CardHeader><CardTitle className="text-lg">Dados da conta</CardTitle><CardDescription>Campos marcados com * são obrigatórios. Contas de responsável continuam sendo criadas pelo fluxo de matrícula.</CardDescription></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={enviar}>
          <div className="space-y-2"><Label htmlFor="usuario-nome">Nome *</Label><Input id="usuario-nome" required minLength={2} maxLength={150} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="usuario-email">E-mail *</Label><Input id="usuario-email" required type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="usuario-telefone">Telefone</Label><Input id="usuario-telefone" maxLength={20} value={telefone} onChange={(e) => setTelefone(e.target.value)} /></div>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">Perfis de equipe *</legend>
            <div className="grid gap-2 sm:grid-cols-2">{PERFIS_EQUIPE.map((perfil) => <label key={perfil} className="flex items-center gap-2 rounded-md border p-3 text-sm"><input type="checkbox" className="h-4 w-4" checked={perfis.includes(perfil)} onChange={() => alternar(perfil)} />{rotuloPerfil(perfil)}</label>)}</div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || perfis.length === 0}>{busy ? "Criando..." : "Criar e enviar convite"}</Button>
            <Button asChild type="button" variant="outline"><Link to={USUARIOS_ADMIN_ROTA}>Cancelar</Link></Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </DashboardShell>;
}
