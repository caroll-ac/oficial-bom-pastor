import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Link2, Trash2 } from "lucide-react";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoEnviar, gestaoGet, mensagem } from "@/lib/portal";
import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";
import { BASE, GestaoShell } from "./comum";

type Parceiro = { id: string; nome: string; descricao: string | null; contato: string | null; site: string | null; logoUrl: string | null; capaUrl: string | null; ativo: boolean; destaque: boolean; mpConectado: boolean; _count: { produtos: number; vendas: number } };

/** Cadastro (id ausente) e gerenciamento (id presente) do parceiro. */
export default function ParceiroForm() {
  const { id } = useParams();
  const novo = !id;
  const navigate = useNavigate();
  const [busca] = useSearchParams();
  const { role } = useAuth();
  const buscar = useCallback(() => (id ? gestaoGet<Parceiro>(`/parceiros/${id}`) : Promise.resolve<Parceiro | null>(null)), [id]);
  const { dados, erro, carregando, recarregar } = useCarregar(buscar);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [contato, setContato] = useState("");
  const [site, setSite] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [destaque, setDestaque] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [ok, setOk] = useState(busca.get("mp") === "conectado" ? "Conta Mercado Pago conectada." : "");

  useEffect(() => {
    if (!dados) return;
    setNome(dados.nome);
    setDescricao(dados.descricao ?? "");
    setContato(dados.contato ?? "");
    setSite(dados.site ?? "");
    setAtivo(dados.ativo);
    setDestaque(dados.destaque);
  }, [dados]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErroForm("");
    setOk("");
    const corpo = { nome: nome.trim(), descricao: descricao.trim() || undefined, contato: contato.trim() || undefined, site: site.trim() || undefined, ativo, destaque };
    try {
      if (novo) {
        const criado = await gestaoEnviar<{ id: string }>("post", "/parceiros", corpo);
        navigate(`${BASE}/parceiros/${criado.id}`);
      } else {
        await gestaoEnviar("patch", `/parceiros/${id}`, corpo);
        setOk("Parceiro salvo.");
        recarregar();
      }
    } catch (err) {
      setErroForm(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  async function enviarLogo(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !id) return;
    setErroForm("");
    const form = new FormData();
    form.append("arquivo", arquivo);
    const r = await api.post(`/api/portal/gestao/parceiros/${id}/logo`, form);
    if (!r.ok) setErroForm(await mensagemDeErro(r, "Não foi possível enviar o logo"));
    else {
      setOk("Logo atualizado.");
      recarregar();
    }
  }

  async function enviarCapa(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !id) return;
    setErroForm("");
    const form = new FormData();
    form.append("arquivo", arquivo);
    const r = await api.post(`/api/portal/gestao/parceiros/${id}/capa`, form);
    if (!r.ok) setErroForm(await mensagemDeErro(r, "Não foi possível enviar a capa"));
    else {
      setOk("Capa atualizada.");
      recarregar();
    }
  }

  async function removerCapa() {
    setErroForm("");
    try {
      await gestaoEnviar("delete", `/parceiros/${id}/capa`);
      setOk("Capa removida.");
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function conectarMp() {
    setErroForm("");
    try {
      const { url } = await gestaoGet<{ url: string }>(`/parceiros/${id}/mp/autorizacao`);
      window.location.assign(url);
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function desconectarMp() {
    if (!window.confirm("Desconectar a conta Mercado Pago deste parceiro? Ele deixa de receber vendas online.")) return;
    try {
      await gestaoEnviar("delete", `/parceiros/${id}/mp`);
      setOk("Conta desconectada.");
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function remover() {
    if (!window.confirm("Remover este parceiro? Só é possível se ele não tiver produtos nem vendas.")) return;
    try {
      await gestaoEnviar("delete", `/parceiros/${id}`);
      navigate(`${BASE}/parceiros`);
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  return (
    <GestaoShell title={novo ? "Novo parceiro" : "Gerenciar parceiro"} description="Dados exibidos no portal público." voltar={{ to: `${BASE}/parceiros`, label: "Parceiros" }}>
      {erro && <ErrorState message={erro} />}
      {carregando && !novo && <LoadingState />}
      {(novo || dados) && (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader><CardTitle>Dados do parceiro</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={salvar} className="space-y-4">
                <div className="space-y-2"><Label htmlFor="pa-nome">Nome</Label><Input id="pa-nome" required minLength={2} maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="pa-desc">Descrição</Label><Textarea id="pa-desc" rows={4} maxLength={2000} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="pa-contato">Contato</Label><Input id="pa-contato" maxLength={200} value={contato} onChange={(e) => setContato(e.target.value)} /></div>
                  <div className="space-y-2"><Label htmlFor="pa-site">Site (https://...)</Label><Input id="pa-site" type="url" maxLength={300} value={site} onChange={(e) => setSite(e.target.value)} /></div>
                </div>
                <div className="flex flex-wrap gap-6">
                  <div className="flex items-center gap-2"><Checkbox id="pa-ativo" checked={ativo} onCheckedChange={(c) => setAtivo(c === true)} /><Label htmlFor="pa-ativo">Ativo (aparece no portal)</Label></div>
                  <div className="flex items-center gap-2"><Checkbox id="pa-dest" checked={destaque} onCheckedChange={(c) => setDestaque(c === true)} /><Label htmlFor="pa-dest">Destaque na página inicial</Label></div>
                </div>
                {erroForm && <ErrorState message={erroForm} />}
                {ok && <SuccessState message={ok} />}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : novo ? "Cadastrar parceiro" : "Salvar"}</Button>
                  {!novo && dados && dados._count.produtos === 0 && dados._count.vendas === 0 && (
                    <Button type="button" variant="outline" onClick={remover}><Trash2 className="mr-2 h-4 w-4" />Remover</Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
          {!novo && dados && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Capa</CardTitle>
                  <CardDescription>Imagem larga exibida no topo do cartão e da página do parceiro. Ideal: proporção 3:1 (por exemplo, 1200 × 400 px).</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dados.capaUrl ? (
                    <img src={dados.capaUrl} alt={`Capa de ${dados.nome}`} className="aspect-[3/1] w-full rounded border object-cover" />
                  ) : (
                    <div className="flex aspect-[3/1] w-full items-center justify-center rounded border border-dashed bg-muted/40 text-sm text-muted-foreground">Sem capa</div>
                  )}
                  <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={enviarCapa} aria-label="Enviar capa" />
                  {dados.capaUrl && <Button type="button" variant="outline" size="sm" onClick={removerCapa}><Trash2 className="mr-2 h-4 w-4" />Remover capa</Button>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Logo</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {dados.logoUrl ? <img src={dados.logoUrl} alt={`Logo de ${dados.nome}`} className="h-24 w-24 rounded border bg-white object-contain" /> : <p className="text-sm text-muted-foreground">Sem logo.</p>}
                  <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={enviarLogo} aria-label="Enviar logo" />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">Mercado Pago <Badge variant={dados.mpConectado ? "default" : "outline"}>{dados.mpConectado ? "Conectado" : "Não conectado"}</Badge></CardTitle>
                  <CardDescription>O parceiro autoriza a conta dele (OAuth). Os valores vão direto para ela, sem comissão da catequese. Nenhuma credencial é exibida.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={conectarMp}><Link2 className="mr-2 h-4 w-4" />{dados.mpConectado ? "Reconectar" : "Conectar conta"}</Button>
                  {dados.mpConectado && role === "admin" && <Button type="button" variant="ghost" onClick={desconectarMp}>Desconectar</Button>}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </GestaoShell>
  );
}
