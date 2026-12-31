import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { EVENTOS_ADMIN_BASE, paraInputLocal, useEventosRota, type EventoAdmin } from "@/lib/eventosAdmin";
import { SELECT_CLASS, mensagemDeErro } from "@/lib/turmasAdmin";

/** Criar (/novo) ou editar (/:id) um evento. A exclusão não existe nesta área. */
export default function FormEvento() {
  const { id } = useParams();
  const edicao = Boolean(id);
  const rota = useEventosRota();
  const navigate = useNavigate();
  const { role } = useAuth();
  // Eventos gerais são publicados para toda a comunidade: só o Administrador cria ou edita (o servidor valida).
  const ehAdmin = role === "admin";

  const [turmas, setTurmas] = useState<{ id: string; nome: string }[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const [titulo, setTitulo] = useState("");
  const [dataEvento, setDataEvento] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [local, setLocal] = useState("");
  const [descricao, setDescricao] = useState("");
  const [obrigatorio, setObrigatorio] = useState(true);
  const [eventoGeral, setEventoGeral] = useState(false);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      try {
        const [rt, re] = await Promise.all([
          api.get("/api/turmas?limit=100"),
          edicao ? api.get(EVENTOS_ADMIN_BASE) : Promise.resolve(null),
        ]);
        if (rt.ok) {
          const corpo = await rt.json();
          if (ativo) setTurmas(Array.isArray(corpo) ? corpo : (corpo?.turmas ?? []));
        }
        if (re) {
          if (!re.ok) throw new Error(await mensagemDeErro(re, "Não foi possível carregar o evento"));
          const evento = ((await re.json()) as EventoAdmin[]).find((e) => e.id === id);
          if (!evento) throw new Error("Evento não encontrado.");
          if (!ativo) return;
          setTitulo(evento.titulo);
          setDataEvento(paraInputLocal(evento.dataEvento));
          setTurmaId(evento.turmaId ?? "");
          setEventoGeral(evento.turmaId === null);
          setLocal(evento.local ?? "");
          setDescricao(evento.descricao ?? "");
          setObrigatorio(evento.obrigatorio ?? true);
        }
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Não foi possível carregar os dados");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [edicao, id]);

  // Coordenador só consulta eventos gerais e precisa escolher uma turma.
  const bloqueado = !ehAdmin && edicao && eventoGeral;

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (salvando || bloqueado) return;
    setSalvando(true);
    setErro("");
    try {
      const corpo = {
        titulo: titulo.trim(),
        dataEvento: new Date(dataEvento).toISOString(),
        descricao: descricao.trim() || undefined,
        local: local.trim() || undefined,
        obrigatorio,
        ...(turmaId ? { turmaId } : {}),
      };
      const response = edicao ? await api.put(`${EVENTOS_ADMIN_BASE}/${id}`, corpo) : await api.post(EVENTOS_ADMIN_BASE, corpo);
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível salvar o evento"));
      navigate(rota, { replace: true, state: { aviso: edicao ? "Evento atualizado." : "Evento criado." } });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar o evento");
      setSalvando(false);
    }
  }

  return (
    <DashboardShell title={edicao ? "Editar evento" : "Novo evento"} description="Os eventos aparecem no cronograma das turmas e dos responsáveis.">
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link to={rota}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao cronograma
          </Link>
        </Button>
        {carregando ? (
          <LoadingState label="Carregando..." />
        ) : (
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">{edicao ? "Dados do evento" : "Cadastrar evento"}</CardTitle>
              <CardDescription>
                {ehAdmin
                  ? "Evento sem turma é geral e fica visível a toda a comunidade, inclusive no site público."
                  : "Você cria e edita eventos de turma. Eventos gerais são publicados pelo Administrador."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={enviar}>
                <div className="space-y-2">
                  <Label htmlFor="ev-titulo">Título</Label>
                  <Input id="ev-titulo" required maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="ev-data">Data e hora</Label>
                    <Input id="ev-data" type="datetime-local" required value={dataEvento} onChange={(e) => setDataEvento(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ev-turma-form">Turma</Label>
                    <select id="ev-turma-form" className={SELECT_CLASS} required={!ehAdmin} disabled={bloqueado} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
                      {ehAdmin && <option value="">Geral (sem turma)</option>}
                      {!ehAdmin && <option value="">Selecione a turma</option>}
                      {turmas.map((t) => (
                        <option key={t.id} value={t.id}>{t.nome}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ev-local">Local</Label>
                  <Input id="ev-local" maxLength={200} value={local} onChange={(e) => setLocal(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ev-descricao">Descrição</Label>
                  <Textarea id="ev-descricao" maxLength={4000} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={obrigatorio} onChange={(e) => setObrigatorio(e.target.checked)} />
                  Presença obrigatória
                </label>
                {bloqueado && <ErrorState message="Este é um evento geral: apenas o Administrador pode editá-lo." />}
                {erro && <ErrorState message={erro} />}
                <div className="flex gap-2">
                  <Button type="submit" disabled={salvando || bloqueado}>{salvando ? "Salvando..." : edicao ? "Salvar alterações" : "Criar evento"}</Button>
                  <Button type="button" variant="outline" disabled={salvando} onClick={() => navigate(rota)}>Cancelar</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}
