import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { API_ROUTES } from "@/lib/routes";
import { ADMIN_NAV_ITEMS, CATECHIST_NAV_ITEMS, COORDENADOR_NAV_ITEMS, PARENT_NAV_ITEMS, SECRETARIA_NAV_ITEMS } from "@/lib/sidebarNavItems";
import { Loader2, Save } from "lucide-react";

type ProfileData = {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  fotoUrl: string | null;
  criadoEm: string;
};

const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/;

export default function MeuPerfil() {
  const { role, updateUserName } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacaoNovaSenha, setConfirmacaoNovaSenha] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const navigationItems = role === "admin"
    ? ADMIN_NAV_ITEMS
    : role === "catequista"
      ? CATECHIST_NAV_ITEMS
      : role === "secretaria"
        ? SECRETARIA_NAV_ITEMS
        : role === "coordenador"
          ? COORDENADOR_NAV_ITEMS
          : PARENT_NAV_ITEMS;

  useEffect(() => {
    let active = true;
    api.get(API_ROUTES.auth.me)
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.message || "Não foi possível carregar o perfil.");
        if (!active) return;
        setProfile(payload);
        setNome(payload.nome ?? "");
        setTelefone(payload.telefone ?? "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        toast({
          title: "Erro ao carregar perfil",
          description: error instanceof Error ? error.message : "Tente novamente.",
          variant: "destructive",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [toast]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nome.trim()) {
      toast({ title: "Nome obrigatório", description: "Informe seu nome.", variant: "destructive" });
      return;
    }

    const changingPassword = Boolean(senhaAtual || novaSenha || confirmacaoNovaSenha);
    if (changingPassword) {
      if (!senhaAtual || !novaSenha || !confirmacaoNovaSenha) {
        toast({ title: "Dados de senha incompletos", description: "Preencha os três campos de senha.", variant: "destructive" });
        return;
      }
      if (novaSenha !== confirmacaoNovaSenha) {
        toast({ title: "Senhas diferentes", description: "A nova senha e a confirmação não coincidem.", variant: "destructive" });
        return;
      }
      if (!STRONG_PASSWORD.test(novaSenha)) {
        toast({ title: "Senha fraca", description: "Use 12 caracteres ou mais, com maiúscula, minúscula, número e símbolo.", variant: "destructive" });
        return;
      }
    }

    const formData = new FormData();
    formData.append("nome", nome.trim());
    formData.append("telefone", telefone.trim());
    if (changingPassword) {
      formData.append("senhaAtual", senhaAtual);
      formData.append("novaSenha", novaSenha);
      formData.append("confirmacaoNovaSenha", confirmacaoNovaSenha);
    }

    setSaving(true);
    try {
      const response = await api.patch(API_ROUTES.auth.me, formData);
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message || "Não foi possível salvar as alterações.");

      setProfile(payload);
      setNome(payload.nome ?? "");
      setTelefone(payload.telefone ?? "");
      updateUserName(payload.nome);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacaoNovaSenha("");
      toast({ title: "Perfil atualizado", description: "Suas alterações foram salvas." });
    } catch (error: unknown) {
      toast({
        title: "Não foi possível salvar",
        description: error instanceof Error ? error.message : "Verifique os dados e tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell items={navigationItems} title="Meu perfil" description="Atualize seus dados e sua senha.">
      <div className="mx-auto w-full max-w-3xl space-y-6">
            {loading ? (
              <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            ) : profile ? (
              <form onSubmit={handleSave} className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Dados pessoais</CardTitle>
                    <CardDescription>Seu e-mail de acesso não pode ser alterado por esta tela.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="profile-name">Nome</Label>
                        <Input id="profile-name" value={nome} onChange={(event) => setNome(event.target.value)} minLength={2} maxLength={150} required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="profile-email">E-mail</Label>
                        <Input id="profile-email" value={profile?.email ?? ""} readOnly />
                      </div>
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor="profile-phone">Telefone</Label>
                        <Input id="profile-phone" type="tel" value={telefone} onChange={(event) => setTelefone(event.target.value)} maxLength={20} />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Segurança</CardTitle>
                    <CardDescription>Deixe em branco para manter sua senha atual.</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="current-password">Senha atual</Label>
                      <Input id="current-password" type="password" autoComplete="current-password" value={senhaAtual} onChange={(event) => setSenhaAtual(event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-password">Nova senha</Label>
                      <Input id="new-password" type="password" autoComplete="new-password" value={novaSenha} onChange={(event) => setNovaSenha(event.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirm-password">Confirmar nova senha</Label>
                      <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmacaoNovaSenha} onChange={(event) => setConfirmacaoNovaSenha(event.target.value)} />
                    </div>
                    <p className="text-xs text-muted-foreground sm:col-span-3">A nova senha deve ter 12 caracteres ou mais, com maiúscula, minúscula, número e símbolo.</p>
                  </CardContent>
                </Card>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving || loading}>
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Salvar alterações
                  </Button>
                </div>
              </form>
            ) : <p role="alert" className="text-destructive">Não foi possível carregar o perfil. Recarregue a página para tentar novamente.</p>}
      </div>
    </DashboardShell>
  );
}