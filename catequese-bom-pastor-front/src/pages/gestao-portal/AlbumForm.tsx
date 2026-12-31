import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Eye, EyeOff, Trash2 } from "lucide-react";
import { ErrorState, LoadingState, SuccessState } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCarregar } from "@/hooks/useCarregar";
import { api } from "@/lib/api";
import { AUTORIZACOES, CATEGORIAS, gestaoEnviar, gestaoGet, mensagem } from "@/lib/portal";
import { mensagemDeErro } from "@/lib/turmasAdmin";
import { BASE, GestaoShell } from "./comum";

type Foto = { id: string; legenda: string | null; url: string | null };
type Album = { id: string; titulo: string; descricao: string | null; dataEvento: string | null; categoria: string; status: "RASCUNHO" | "PUBLICADO"; autorizacaoImagem: string; autorizacaoObs: string | null; fotos: Foto[] };

export default function AlbumForm() {
  const { id } = useParams();
  const novo = !id;
  const navigate = useNavigate();
  const buscar = useCallback(() => (id ? gestaoGet<Album>(`/albuns/${id}`) : Promise.resolve<Album | null>(null)), [id]);
  const { dados: album, erro, carregando, recarregar } = useCarregar(buscar);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState("");
  const [categoria, setCategoria] = useState("CELEBRACOES");
  const [autorizacao, setAutorizacao] = useState("NAO_INFORMADA");
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    if (!album) return;
    setTitulo(album.titulo);
    setDescricao(album.descricao ?? "");
    setData(album.dataEvento ? album.dataEvento.slice(0, 10) : "");
    setCategoria(album.categoria);
    setAutorizacao(album.autorizacaoImagem);
    setObs(album.autorizacaoObs ?? "");
  }, [album]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErroForm("");
    setOk("");
    const corpo = { titulo: titulo.trim(), descricao: descricao.trim() || undefined, dataEvento: data || undefined, categoria, autorizacaoImagem: autorizacao, autorizacaoObs: obs.trim() || undefined };
    try {
      if (novo) {
        const criado = await gestaoEnviar<{ id: string }>("post", "/albuns", corpo);
        navigate(`${BASE}/galeria/${criado.id}`);
      } else {
        await gestaoEnviar("patch", `/albuns/${id}`, corpo);
        setOk("Álbum salvo.");
        recarregar();
      }
    } catch (err) {
      setErroForm(mensagem(err));
    } finally {
      setSalvando(false);
    }
  }

  async function acao(rota: "publicar" | "ocultar", sucesso: string) {
    setErroForm("");
    setOk("");
    try {
      await gestaoEnviar("patch", `/albuns/${id}/${rota}`);
      setOk(sucesso);
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function enviarFotos(e: ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!arquivos.length || !id) return;
    setErroForm("");
    const form = new FormData();
    arquivos.forEach((a) => form.append("arquivos", a));
    const r = await api.post(`/api/portal/gestao/albuns/${id}/fotos`, form);
    if (!r.ok) setErroForm(await mensagemDeErro(r, "Não foi possível enviar as fotos"));
    else recarregar();
  }

  async function mover(indice: number, delta: number) {
    if (!album) return;
    const ids = album.fotos.map((f) => f.id);
    const alvo = indice + delta;
    if (alvo < 0 || alvo >= ids.length) return;
    [ids[indice], ids[alvo]] = [ids[alvo], ids[indice]];
    try {
      await gestaoEnviar("put", `/albuns/${id}/fotos/ordem`, { ids });
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function removerFoto(fotoId: string) {
    if (!window.confirm("Remover esta foto?")) return;
    try {
      await gestaoEnviar("delete", `/albuns/${id}/fotos/${fotoId}`);
      recarregar();
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  async function removerAlbum() {
    if (!window.confirm("Remover o álbum e todas as suas fotos? Esta ação não pode ser desfeita.")) return;
    try {
      await gestaoEnviar("delete", `/albuns/${id}`);
      navigate(`${BASE}/galeria`);
    } catch (err) {
      setErroForm(mensagem(err));
    }
  }

  const publicado = album?.status === "PUBLICADO";
  return (
    <GestaoShell title={novo ? "Novo álbum" : "Gerenciar álbum"} description="Fotos de catequizandos só são publicadas com autorização adequada, principalmente de menores." voltar={{ to: `${BASE}/galeria`, label: "Galeria" }}>
      {erro && <ErrorState message={erro} />}
      {carregando && !novo && <LoadingState />}
      {(novo || album) && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">Dados do álbum {!novo && <Badge variant={publicado ? "default" : "secondary"}>{publicado ? "Publicado" : "Rascunho"}</Badge>}</CardTitle>
              {novo && <CardDescription>O álbum nasce como rascunho. Depois de enviar as fotos e informar a autorização, publique.</CardDescription>}
            </CardHeader>
            <CardContent>
              <form onSubmit={salvar} className="space-y-4">
                <div className="space-y-2"><Label htmlFor="al-t">Título</Label><Input id="al-t" required minLength={2} maxLength={160} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="al-d">Descrição</Label><Textarea id="al-d" rows={3} maxLength={2000} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="al-data">Data do evento</Label><Input id="al-data" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
                  <div className="space-y-2">
                    <Label htmlFor="al-cat">Categoria</Label>
                    <Select value={categoria} onValueChange={setCategoria}>
                      <SelectTrigger id="al-cat"><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(CATEGORIAS).map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="al-aut">Autorização de uso de imagem</Label>
                  <Select value={autorizacao} onValueChange={setAutorizacao}>
                    <SelectTrigger id="al-aut"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(AUTORIZACOES).map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input aria-label="Observação sobre a autorização" placeholder="Observação (ex.: termo assinado em 10/03)" maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} />
                </div>
                {erroForm && <ErrorState message={erroForm} />}
                {ok && <SuccessState message={ok} />}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={salvando}>{salvando ? "Salvando..." : novo ? "Criar álbum" : "Salvar"}</Button>
                  {!novo && (publicado ? (
                    <Button type="button" variant="outline" onClick={() => acao("ocultar", "Álbum oculto (voltou para rascunho).")}><EyeOff className="mr-2 h-4 w-4" />Ocultar</Button>
                  ) : (
                    <Button type="button" variant="secondary" onClick={() => acao("publicar", "Álbum publicado.")}><Eye className="mr-2 h-4 w-4" />Publicar</Button>
                  ))}
                  {!novo && <Button type="button" variant="ghost" onClick={removerAlbum}><Trash2 className="mr-2 h-4 w-4" />Remover álbum</Button>}
                </div>
              </form>
            </CardContent>
          </Card>
          {album && (
            <Card>
              <CardHeader><CardTitle>Fotos ({album.fotos.length})</CardTitle><CardDescription>JPEG, PNG ou WebP, até 8 MB cada, 20 por envio.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <Input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={enviarFotos} aria-label="Adicionar fotos" />
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {album.fotos.map((f, i) => (
                    <li key={f.id} className="space-y-1">
                      {f.url && <img src={f.url} alt={f.legenda ?? `Foto ${i + 1}`} className="aspect-square w-full rounded border object-cover" loading="lazy" />}
                      <div className="flex justify-between">
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Mover para antes"><ArrowUp className="h-4 w-4" /></Button>
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={i === album.fotos.length - 1} onClick={() => mover(i, 1)} aria-label="Mover para depois"><ArrowDown className="h-4 w-4" /></Button>
                        <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => removerFoto(f.id)} aria-label="Remover foto"><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </GestaoShell>
  );
}
