import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState } from "@/components/layout/PageStates";
import { SELECT_CLASS } from "@/lib/turmasAdmin";

export type StatusFrequencia = "PRESENTE" | "AUSENTE" | "JUSTIFICADO";

export interface RegistroCorrecao {
  id: string;
  catequizandoNome: string;
  encontroData?: string | null;
  tema?: string | null;
  status: StatusFrequencia;
}

const ROTULO: Record<StatusFrequencia, string> = {
  PRESENTE: "Presente",
  AUSENTE: "Ausente",
  JUSTIFICADO: "Justificado",
};

interface Props {
  registro: RegistroCorrecao | null;
  onClose: () => void;
  onSalvar: (id: string, status: StatusFrequencia, motivo?: string) => Promise<void>;
}

export function CorrigirFrequenciaDialog({ registro, onClose, onSalvar }: Props) {
  const [novoStatus, setNovoStatus] = useState<StatusFrequencia | "">("");
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setNovoStatus("");
    setMotivo("");
    setConfirmando(false);
    setErro(null);
  }, [registro?.id]);

  if (!registro) return null;
  const data = registro.encontroData ? new Date(registro.encontroData).toLocaleDateString("pt-BR") : "—";

  const salvar = async () => {
    if (!novoStatus) return;
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar(registro.id, novoStatus, novoStatus === "JUSTIFICADO" && motivo.trim() ? motivo.trim() : undefined);
      onClose();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível corrigir a frequência.");
      setConfirmando(false);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !salvando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corrigir frequência</DialogTitle>
          <DialogDescription>
            {registro.catequizandoNome} · encontro de {data}
            {registro.tema ? ` · ${registro.tema}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm">
            Situação atual: <strong>{ROTULO[registro.status]}</strong>
          </p>

          <div className="space-y-2">
            <Label htmlFor="nova-situacao">Situação corrigida</Label>
            <select
              id="nova-situacao"
              className={SELECT_CLASS}
              value={novoStatus}
              disabled={confirmando || salvando}
              onChange={(e) => setNovoStatus(e.target.value as StatusFrequencia | "")}
            >
              <option value="">Selecione</option>
              {(Object.keys(ROTULO) as StatusFrequencia[])
                .filter((s) => s !== registro.status)
                .map((s) => (
                  <option key={s} value={s}>
                    {ROTULO[s]}
                  </option>
                ))}
            </select>
          </div>

          {novoStatus === "JUSTIFICADO" && (
            <div className="space-y-2">
              <Label htmlFor="motivo-justificativa">Motivo da justificativa (opcional)</Label>
              <Textarea
                id="motivo-justificativa"
                value={motivo}
                maxLength={500}
                disabled={confirmando || salvando}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </div>
          )}

          {confirmando && novoStatus && (
            <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Confirma alterar <strong>{ROTULO[registro.status]}</strong> para <strong>{ROTULO[novoStatus]}</strong>? O registro será
              sobrescrito e a data do registro passará a ser a de agora. O sistema não guarda o valor anterior nem quem fez a correção.
            </div>
          )}

          {erro && <ErrorState message={erro} />}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={salvando} onClick={confirmando ? () => setConfirmando(false) : onClose}>
            {confirmando ? "Voltar" : "Cancelar"}
          </Button>
          {confirmando ? (
            <Button disabled={salvando} onClick={() => void salvar()}>
              {salvando ? "Salvando..." : "Confirmar correção"}
            </Button>
          ) : (
            <Button disabled={!novoStatus} onClick={() => setConfirmando(true)}>
              Continuar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
