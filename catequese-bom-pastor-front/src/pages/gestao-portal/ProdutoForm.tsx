import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCarregar } from "@/hooks/useCarregar";
import { api } from "@/lib/api";
import { gestaoEnviar, gestaoGet, mensagem, reaisParaCentavos, type Imagem } from "@/lib/portal";
import { mensagemDeErro } from "@/lib/turmasAdmin";
import { BASE, GestaoShell } from "./comum";

const MAX_IMAGENS = 6;

type Produto = { id: string; parceiroId: string; nome: string; descricao: string | null; precoCentavos: number; disponivel: boolean; publicado: boolean; imagens: Imagem[]; _count: { vendas: number } };

export default function ProdutoForm() {
  const [enviandoImagens, setEnviandoImagens] = useState(false);
  const { id } = useParams();
  const [busca] = useSearchParams();
  const novo = !id;
  const navigate = useNavigate();
  const buscar = useCallback(
    async () => ({
      produto: id ? await gestaoGet<Produto>(`/produtos/${id}`) : null,
      parceiros: await gestaoGet<{ id: string; nome: string }[]>("/parceiros"),
    }),
    [id],
  );
  const { dados, erro, carregando, recarregar } = useCarregar(buscar);
  const [parceiroId, setParceiroId] = useState(busca.get("parceiroId") ?? "");
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [preco, setPreco] = useState("");
  const [disponivel, setDisponivel] = useState(true);
  const [publicado, setPublicado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    const p = dados?.produto;
    if (!p) return;
    setParceiroId(p.parceiroId);
    setNome(p.nome);
    setDescricao(p.descricao ?? "");
    setPreco((p.precoCentavos / 100).toFixed(2).replace(".", ","));
    setDisponivel(p.disponivel);
    setPublicado(p.publicado);
  }, [dados]);

  const centavos = reaisParaCentavos(preco);
  const precoValido = Number.isFinite(centavos) && centavos >= 100 && centavos <= 100_000_000;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !precoValido || (novo && !parceiroId)) return;
    setSalvando(true);
    setErroForm("");
    setOk("");
    try {
      const corpo = { nome: nome.trim(), descricao: descricao.trim() || undefined, precoCentavos: centavos, disponivel, publicado };
      if (novo) {
        const criado = await gestaoEnviar<{ id: string }>("post", "/produtos", { ...corpo, parceiroId });
        navigate(`${BASE}/produtos/${criado.id}`);
      } else {
        await gestaoEnviar("patch", `/produtos/${id}`, corpo);
        setOk("Produto salvo.");
        recarregar();
      }
    } catch (err) {
      setErroForm(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  async function enviarImagens(e: ChangeEvent<HTMLInputElement>) {
    const escolhidos = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!escolhidos.length || !id) return;
    const vagas = Math.max(0, MAX_IMAGENS - (dados?.produto?.imagens.length ?? 0));
    const arquivos = escolhidos.slice(0, vagas);
    setErroForm("");
    setOk("");
    setEnviandoImagens(true);
    const falhas: string[] = [];
    let enviadas = 0;
    // Uma requisição por foto (o servidor recebe um arquivo por vez); em sequência para manter a ordem.
    for (const arquivo of arquivos) {
      const form = new FormData();
      form.append("arquivo", arquivo);
      const r = await api.post(`/api/portal/gestao/produtos/${id}/imagens`, form);
      if (r.ok) enviadas += 1;
      else falhas.push(`${arquivo.name}: ${await mensagemDeErro(r, "não foi possível enviar")}`);
    }
    setEnviandoImagens(false);
    if (escolhidos.length > arquivos.length) falhas.push(`Limite de ${MAX_IMAGENS} imagens: ${escolhidos.length - arquivos.length} arquivo(s) ignorado(s).`);
    if (falhas.length) setErroForm(falhas.join(" "));
    if (enviadas) {
      setOk(enviadas === 1 ? "1 imagem enviada." : `${enviadas} imagens enviadas.`);
      recarregar();
    }
  }

  async function removerImagem(imagemId: string) {
    try {
      await gestaoEnviar("delete", `/produtos/${id}/imagens/${imagemId}`);
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function remover() {
    if (!window.confirm("Remover este produto? Só é possível se não houver vendas registradas.")) return;
    try {
      await gestaoEnviar("delete", `/produtos/${id}`);
      navigate(`${BASE}/produtos`);
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  const produto = dados?.produto;
  return (
    <GestaoShell title={novo ? "Novo produto" : "Gerenciar produto"} description="O preço cadastrado aqui é o único usado na cobrança." voltar={{ to: `${BASE}/produtos`, label: "Produtos" }}>
      {erro && <ErrorState message={erro} />}
      {carregando && <LoadingState />}
      {dados && (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader><CardTitle>Dados do produto</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={salvar} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pr-par">Parceiro</Label>
                  <Select value={parceiroId} onValueChange={setParceiroId} disabled={!novo}>
                    <SelectTrigger id="pr-par"><SelectValue placeholder="Escolha o parceiro" /></SelectTrigger>
                    <SelectContent>{dados.parceiros.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label htmlFor="pr-nome">Nome</Label><Input id="pr-nome" required minLength={2} maxLength={160} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="pr-desc">Descrição</Label><Textarea id="pr-desc" rows={4} maxLength={3000} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
                <div className="space-y-2">
                  <Label htmlFor="pr-preco">Preço (R$)</Label>
                  <Input id="pr-preco" inputMode="decimal" required value={preco} onChange={(e) => setPreco(e.target.value)} aria-invalid={!!preco && !precoValido} />
                  {!!preco && !precoValido && <p role="alert" className="text-sm text-destructive">Informe um valor entre R$ 1,00 e R$ 1.000.000,00.</p>}
                </div>
                <div className="flex flex-wrap gap-6">
                  <div className="flex items-center gap-2"><Checkbox id="pr-disp" checked={disponivel} onCheckedChange={(c) => setDisponivel(c === true)} /><Label htmlFor="pr-disp">Disponível para compra</Label></div>
                  <div className="flex items-center gap-2"><Checkbox id="pr-pub" checked={publicado} onCheckedChange={(c) => setPublicado(c === true)} /><Label htmlFor="pr-pub">Publicado no portal</Label></div>
                </div>
                {erroForm && <ErrorState message={erroForm} />}
                {ok && <SuccessState message={ok} />}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={salvando || !precoValido || (novo && !parceiroId)}>{salvando ? "Salvando..." : novo ? "Cadastrar produto" : "Salvar"}</Button>
                  {!novo && produto && produto._count.vendas === 0 && <Button type="button" variant="outline" onClick={remover}><Trash2 className="mr-2 h-4 w-4" />Remover</Button>}
                </div>
              </form>
            </CardContent>
          </Card>
          {!produto && (
            <Card>
              <CardHeader><CardTitle>Imagens</CardTitle></CardHeader>
              <CardContent><p className="text-sm text-muted-foreground">Cadastre o produto primeiro. Depois você poderá adicionar até {MAX_IMAGENS} fotos, várias de uma vez.</p></CardContent>
            </Card>
          )}
          {produto && (
            <Card>
              <CardHeader><CardTitle>Imagens <span className="text-sm font-normal text-muted-foreground">({produto.imagens.length} de {MAX_IMAGENS})</span></CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <ul className="grid grid-cols-2 gap-2">
                  {produto.imagens.map((img, i) => (
                    <li key={img.id} className="relative">
                      {img.url && <img src={img.url} alt="" className="aspect-square w-full rounded border object-cover" loading="lazy" />}
                      {i === 0 && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">Capa</span>}
                      <Button type="button" size="icon" variant="secondary" className="absolute right-1 top-1 h-7 w-7" onClick={() => removerImagem(img.id)} aria-label="Remover imagem"><Trash2 className="h-3.5 w-3.5" /></Button>
                    </li>
                  ))}
                </ul>
                {produto.imagens.length < MAX_IMAGENS && (
                  <Input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={enviarImagens} disabled={enviandoImagens} aria-label="Adicionar imagens" />
                )}
                {enviandoImagens && <p role="status" className="text-sm text-muted-foreground">Enviando imagens...</p>}
                <p className="text-xs text-muted-foreground">Até {MAX_IMAGENS} imagens (JPEG, PNG ou WebP, 8 MB cada). Você pode escolher várias de uma vez. A primeira é a capa.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </GestaoShell>
  );
}
