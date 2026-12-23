import { useEffect, useState } from "react";
import { ErrorState } from "@/components/layout/PageStates";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { mensagemDeErro } from "@/lib/turmasAdmin";

export type AlvoDesvinculo = { id: string; nome: string; turmaNome: string };

type Props = { alvo: AlvoDesvinculo | null; onClose: () => void; onDone: (mensagem: string) => void };

const MINIMO = 5;

/** Remove somente o vínculo atual com a turma (mesma operação do servidor nas duas telas). Histórico é preservado. */
export function DesvincularTurmaDialog({ alvo, onClose, onDone }: Props) {
  const [justificativa, setJustificativa] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (alvo) { setJustificativa(""); setErro(""); setSalvando(false); }
  }, [alvo]);

  const valida = justificativa.trim().length >= MINIMO;

  const confirmar = async () => {
    if (!alvo || !valida || salvando) return;
    setSalvando(true);
    setErro("");
    try {
      const response = await api.post(`/api/catequizandos/${alvo.id}/desvincular-turma`, { justificativa: justificativa.trim() });
      if (!response.ok) throw new Error(await mensagemDeErro(response, "Não foi possível desvincular o catequizando da turma."));
      onDone(`${alvo.nome} foi desvinculado(a) da turma ${alvo.turmaNome} e está sem turma.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha de conexão.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={!!alvo} onOpenChange={(aberto) => !aberto && !salvando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desvincular da turma</DialogTitle>
          <DialogDescription>
            {alvo?.nome} · turma atual: {alvo?.turmaNome}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Somente o vínculo com a turma será removido. A matrícula, a etapa, o responsável, os documentos e as presenças já registradas são preservados; o catequizando passa a aparecer como &quot;Sem turma&quot;.
        </p>
        <div className="space-y-2">
          <Label htmlFor="desvincular-justificativa">Justificativa *</Label>
          <Textarea
            id="desvincular-justificativa"
            rows={3}
            maxLength={500}
            value={justificativa}
            disabled={salvando}
            placeholder="Informe o motivo da desvinculação"
            onChange={(e) => setJustificativa(e.target.value)}
          />
          {justificativa.length > 0 && !valida && <p className="text-xs text-destructive">Informe ao menos {MINIMO} caracteres.</p>}
        </div>
        {erro && <ErrorState message={erro} />}
        <DialogFooter>
          <Button variant="outline" disabled={salvando} onClick={onClose}>Cancelar</Button>
          <Button variant="destructive" disabled={!valida || salvando} onClick={() => void confirmar()}>
            {salvando ? "Desvinculando..." : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
