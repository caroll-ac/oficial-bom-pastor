import { useEffect, useState } from 'react';
import { ErrorState } from '@/components/layout/PageStates';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { AtualizarEncontroInput, EncontroCatequetico } from '@/hooks/useEncontros';

type Props = {
  encontro: EncontroCatequetico | null;
  onClose: () => void;
  /** Deve lançar um Error com a mensagem a exibir quando o salvamento falhar. */
  onSave: (encontro: EncontroCatequetico, dados: AtualizarEncontroInput) => Promise<void>;
};

/** Valor de <input type="datetime-local"> no horário local (toISOString() devolveria UTC e deslocaria a hora). */
const paraCampoDataHora = (valor: string) => {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`;
};

/** Catequista: remarca a data e anota observações. Tema e conteúdo são da coordenação. */
export function RemarcarEncontroDialog({ encontro, onClose, onSave }: Props) {
  const [data, setData] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (encontro) {
      setData(paraCampoDataHora(encontro.data));
      setObservacoes(encontro.observacoes ?? '');
      setErro('');
      setSalvando(false);
    }
  }, [encontro]);

  const comChamada = (encontro?.chamada?.registrados ?? 0) > 0;

  async function salvar() {
    if (!encontro || !data) return;
    setSalvando(true);
    setErro('');
    try {
      const dataMudou = data !== paraCampoDataHora(encontro.data);
      await onSave(encontro, {
        data: dataMudou ? new Date(data).toISOString() : undefined,
        observacoes: observacoes.trim(),
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar o encontro.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={encontro !== null} onOpenChange={(aberto) => !aberto && !salvando && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remarcar encontro</DialogTitle>
          <DialogDescription>
            {encontro ? `${encontro.tema || 'Encontro'} · ${encontro.turma?.nome ?? ''}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {erro && <ErrorState message={erro} />}
          <div className="space-y-1">
            <Label htmlFor="remarcar-data">Data e hora</Label>
            <Input id="remarcar-data" type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} disabled={salvando || comChamada} />
            {comChamada && (
              <p className="text-sm text-muted-foreground">A chamada deste encontro já foi registrada: a data não pode mais ser alterada.</p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="remarcar-obs">Observações</Label>
            <Textarea id="remarcar-obs" rows={4} placeholder="Ex.: encontro remarcado por causa de feriado" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} disabled={salvando} />
          </div>
          <p className="text-xs text-muted-foreground">Tema e conteúdo são definidos pela coordenação.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={salvando}>Cancelar</Button>
          <Button onClick={() => void salvar()} disabled={salvando || !data}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
