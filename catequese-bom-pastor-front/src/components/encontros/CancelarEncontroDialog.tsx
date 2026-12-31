import { useEffect, useState } from 'react';
import { ErrorState } from '@/components/layout/PageStates';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export type AlvoCancelamento = { id: string; tema: string; turmaNome: string; comChamada: boolean };

type Props = {
  alvo: AlvoCancelamento | null;
  onClose: () => void;
  /** Deve lançar um Error com a mensagem a exibir quando o cancelamento falhar. */
  onConfirm: (alvo: AlvoCancelamento, motivo: string) => Promise<void>;
};

const MINIMO = 5;

/** Substitui confirm/prompt: pede o motivo, explica o efeito e mostra o erro da API dentro do próprio diálogo. */
export function CancelarEncontroDialog({ alvo, onClose, onConfirm }: Props) {
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (alvo) {
      setMotivo('');
      setErro('');
      setSalvando(false);
    }
  }, [alvo]);

  const valido = motivo.trim().length >= MINIMO;

  const confirmar = async () => {
    if (!alvo || !valido || salvando) return;
    setSalvando(true);
    setErro('');
    try {
      await onConfirm(alvo, motivo.trim());
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha de conexão.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={!!alvo} onOpenChange={(aberto) => !aberto && !salvando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar encontro</DialogTitle>
          <DialogDescription>
            {alvo?.tema} · {alvo?.turmaNome}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          O encontro fica marcado como cancelado, deixa de entrar nas estatísticas e não pode mais ser editado.
          {alvo?.comChamada ? ' As presenças já registradas são preservadas.' : ''}
        </p>
        <div className="space-y-2">
          <Label htmlFor="cancelar-encontro-motivo">Motivo *</Label>
          <Textarea
            id="cancelar-encontro-motivo"
            rows={3}
            maxLength={500}
            value={motivo}
            disabled={salvando}
            placeholder="Informe o motivo do cancelamento"
            onChange={(e) => setMotivo(e.target.value)}
          />
          {motivo.length > 0 && !valido && <p className="text-xs text-destructive">Informe ao menos {MINIMO} caracteres.</p>}
        </div>
        {erro && <ErrorState message={erro} />}
        <DialogFooter>
          <Button variant="outline" disabled={salvando} onClick={onClose}>
            Voltar
          </Button>
          <Button variant="destructive" disabled={!valido || salvando} onClick={() => void confirmar()}>
            {salvando ? 'Cancelando...' : 'Cancelar encontro'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
