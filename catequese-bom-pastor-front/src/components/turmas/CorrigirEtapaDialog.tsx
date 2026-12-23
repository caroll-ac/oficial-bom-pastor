import { useEffect, useState } from "react";
import { ErrorState, LoadingState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { SELECT_CLASS, mensagemDeErro } from "@/lib/turmasAdmin";

type Opcao = { id: string; nome: string };
type TurmaOpcao = Opcao & { etapa: { id: string } };

export type AlvoCorrecaoEtapa = {
  matriculaId: string;
  nome: string;
  etapaAtual: Opcao | null;
  turmaAtual: Opcao | null;
};

type Props = { alvo: AlvoCorrecaoEtapa | null; onClose: () => void; onDone: (mensagem: string) => void };

/** Corrige a etapa pela matrícula. Em turma, a troca de turma (da nova etapa) é obrigatória e atômica no servidor. */
export function CorrigirEtapaDialog({ alvo, onClose, onDone }: Props) {
  const [etapas, setEtapas] = useState<Opcao[]>([]);
  const [turmas, setTurmas] = useState<TurmaOpcao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [etapaId, setEtapaId] = useState("");
  const [turmaId, setTurmaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!alvo) return;
    setEtapaId(""); setTurmaId(""); setMotivo(""); setConfirmando(false); setErro("");
    let ativo = true;
    setCarregando(true);
    (async () => {
      try {
        const [re, rt] = await Promise.all([api.get("/api/etapas"), api.get("/api/turmas?limit=100")]);
        if (!re.ok || !rt.ok) throw new Error(await mensagemDeErro(!re.ok ? re : rt, "Não foi possível carregar etapas e turmas."));
        const corpoE = await re.json();
        const corpoT = await rt.json();
        if (!ativo) return;
        setEtapas((Array.isArray(corpoE) ? corpoE : corpoE.etapas ?? []).map((e: Opcao) => ({ id: String(e.id), nome: e.nome })));
        const lista: TurmaOpcao[] = corpoT.data?.turmas ?? corpoT.turmas ?? [];
        setTurmas(lista.map((t) => ({ id: String(t.id), nome: t.nome, etapa: { id: String(t.etapa?.id) } })));
      } catch (e) {
        if (ativo) setErro(e instanceof Error ? e.message : "Falha de conexão.");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => { ativo = false; };
  }, [alvo]);

  const exigeTurma = !!alvo?.turmaAtual;
  const turmasDaEtapa = turmas.filter((t) => t.etapa.id === etapaId);
  const novaEtapa = etapas.find((e) => e.id === etapaId);
  const novaTurma = turmasDaEtapa.find((t) => t.id === turmaId);
  const podeContinuar = !!etapaId && motivo.trim().length >= 3 && (!exigeTurma || !!turmaId);

  async function salvar() {
    if (!alvo || salvando) return;
    setSalvando(true); setErro("");
    try {
      const response = await api.patch(`/api/matriculas/${alvo.matriculaId}/etapa`, {
        etapaId, motivo: motivo.trim(), ...(exigeTurma ? { turmaId } : {}),
      });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível corrigir a etapa."));
      onDone(`Etapa de ${alvo.nome} corrigida para ${novaEtapa?.nome ?? ""}${novaTurma ? `, turma ${novaTurma.nome}` : ""}.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha de conexão.");
      setConfirmando(false);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={!!alvo} onOpenChange={(aberto) => { if (!aberto && !salvando) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corrigir etapa</DialogTitle>
          <DialogDescription>
            {alvo?.nome} · etapa atual: {alvo?.etapaAtual?.nome ?? "—"}{alvo?.turmaAtual ? ` · turma: ${alvo.turmaAtual.nome}` : ""}
          </DialogDescription>
        </DialogHeader>
        {erro && <ErrorState message={erro} />}
        {carregando ? <LoadingState label="Carregando..." /> : confirmando ? (
          <p className="text-sm">
            Confirma alterar a etapa de <strong>{alvo?.nome}</strong> para <strong>{novaEtapa?.nome}</strong>
            {novaTurma ? <> e transferir para a turma <strong>{novaTurma.nome}</strong></> : null}? O motivo fica registrado no histórico da matrícula. As presenças já registradas permanecem na turma anterior.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="nova-etapa">Nova etapa</Label>
              <select id="nova-etapa" className={SELECT_CLASS} value={etapaId} onChange={(e) => { setEtapaId(e.target.value); setTurmaId(""); }}>
                <option value="">Selecione a etapa</option>
                {etapas.filter((e) => e.id !== alvo?.etapaAtual?.id).map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </select>
            </div>
            {exigeTurma && etapaId && (
              <div className="space-y-2">
                <Label htmlFor="nova-turma">Turma da nova etapa</Label>
                {turmasDaEtapa.length === 0 ? (
                  <ErrorState message="Não há turma ativa nesta etapa. Crie uma turma antes de corrigir a etapa." />
                ) : (
                  <select id="nova-turma" className={SELECT_CLASS} value={turmaId} onChange={(e) => setTurmaId(e.target.value)}>
                    <option value="">Selecione a turma</option>
                    {turmasDaEtapa.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </select>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="motivo-etapa">Motivo da correção</Label>
              <Textarea id="motivo-etapa" maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: etapa informada incorretamente na matrícula" />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={salvando} onClick={() => (confirmando ? setConfirmando(false) : onClose())}>{confirmando ? "Voltar" : "Cancelar"}</Button>
          {confirmando
            ? <Button disabled={salvando} onClick={() => void salvar()}>{salvando ? "Salvando..." : "Confirmar correção"}</Button>
            : <Button disabled={!podeContinuar || carregando} onClick={() => setConfirmando(true)}>Continuar</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
