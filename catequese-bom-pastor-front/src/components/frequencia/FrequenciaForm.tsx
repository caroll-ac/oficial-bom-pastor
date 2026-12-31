import { useMemo, useState } from 'react';
import { AlertCircle, Check, CheckCircle, FileText, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Catequizando {
  id: string;
  nome: string;
}

type Status = 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';

interface Presenca {
  catequizandoId: string;
  status: Status;
  motivo?: string;
}

interface FrequenciaFormProps {
  encontroId: string;
  catequizandos: Catequizando[];
  onSubmit: (presencas: Presenca[]) => Promise<void>;
  onCancel: () => void;
  loading?: boolean;
  initialPresencas?: Presenca[];
}

const OPCOES: Array<{ valor: Status; rotulo: string; ativo: string; icone: typeof Check }> = [
  { valor: 'PRESENTE', rotulo: 'Presente', ativo: 'bg-green-600 text-white border-green-600 shadow-sm', icone: Check },
  { valor: 'AUSENTE', rotulo: 'Falta', ativo: 'bg-red-600 text-white border-red-600 shadow-sm', icone: X },
  { valor: 'JUSTIFICADO', rotulo: 'Justificada', ativo: 'bg-yellow-500 text-white border-yellow-500 shadow-sm', icone: FileText },
];
const LINHA: Record<Status | 'NENHUM', string> = {
  PRESENTE: 'border-l-green-500 bg-green-50/70',
  AUSENTE: 'border-l-red-500 bg-red-50/70',
  JUSTIFICADO: 'border-l-yellow-500 bg-yellow-50/70',
  NENHUM: 'border-l-transparent bg-background',
};
const iniciais = (nome: string) =>
  nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');

/** Chamada digital: uma linha por catequizando com botões Presente / Falta / Justificada (a justificada pede o motivo). */
export function FrequenciaForm({
  encontroId,
  catequizandos,
  onSubmit,
  onCancel,
  loading = false,
  initialPresencas = [],
}: FrequenciaFormProps) {
  const [presencas, setPresencas] = useState<Map<string, Status>>(
    new Map(initialPresencas.map((p) => [p.catequizandoId, p.status])),
  );
  const [motivos, setMotivos] = useState<Map<string, string>>(
    new Map(initialPresencas.filter((p) => p.motivo).map((p) => [p.catequizandoId, p.motivo as string])),
  );
  // Quem já estava justificado ao abrir a chamada mantém o motivo já registrado, se nada for digitado.
  const jaJustificados = useMemo(
    () => new Set(initialPresencas.filter((p) => p.status === 'JUSTIFICADO').map((p) => p.catequizandoId)),
    [initialPresencas],
  );
  const [busca, setBusca] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const contar = (s: Status) => Array.from(presencas.values()).filter((v) => v === s).length;
  const presentes = contar('PRESENTE');
  const faltas = contar('AUSENTE');
  const justificadas = contar('JUSTIFICADO');
  const marcados = presencas.size;
  const total = catequizandos.length;
  const visiveis = catequizandos
    .map((c, i) => ({ ...c, numero: i + 1 }))
    .filter((c) => c.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  const marcar = (catequizandoId: string, status: Status) => setPresencas(new Map(presencas).set(catequizandoId, status));

  const marcarTodos = (status: 'PRESENTE' | 'AUSENTE') =>
    setPresencas(new Map(catequizandos.map((c) => [c.id, status] as const)));

  const handleSubmit = async () => {
    setError(null);
    setSuccess(false);
    try {
      const presencasArray: Presenca[] = Array.from(presencas.entries()).map(([catequizandoId, status]) => {
        const motivo = (motivos.get(catequizandoId) ?? '').trim();
        return { catequizandoId, status, ...(status === 'JUSTIFICADO' && motivo ? { motivo } : {}) };
      });

      if (presencasArray.length === 0) {
        throw new Error('Nenhum catequizando foi marcado');
      }
      const semMotivo = presencasArray.filter(
        (p) => p.status === 'JUSTIFICADO' && !p.motivo && !jaJustificados.has(p.catequizandoId),
      );
      if (semMotivo.length > 0) {
        const nomes = semMotivo.map((p) => catequizandos.find((c) => c.id === p.catequizandoId)?.nome ?? '').filter(Boolean);
        throw new Error(`Informe o motivo da justificativa de: ${nomes.join(', ')}`);
      }

      await onSubmit(presencasArray);
      setSuccess(true);
      setTimeout(() => {
        setPresencas(new Map());
        setMotivos(new Map());
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar frequência');
    }
  };

  return (
    <Card data-encontro={encontroId}>
      <CardContent className="space-y-4 pt-6">
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CheckCircle className="h-4 w-4 shrink-0" />
            Frequência registrada com sucesso!
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full border px-3 py-1">Total: <b>{total}</b></span>
          <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1 text-green-700">Presentes: <b>{presentes}</b></span>
          <span className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-700">Faltas: <b>{faltas}</b></span>
          <span className="rounded-full border border-yellow-200 bg-yellow-50 px-3 py-1 text-yellow-700">Justificadas: <b>{justificadas}</b></span>
          <span className="rounded-full border border-dashed px-3 py-1 text-muted-foreground">Sem marcação: <b>{total - marcados}</b></span>
        </div>

        <div>
          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
            <span>{marcados} de {total} marcados</span>
            <span>{total ? Math.round((marcados / total) * 100) : 0}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${total ? (marcados / total) * 100 : 0}%` }} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input className="pl-9" placeholder="Buscar catequizando" aria-label="Buscar catequizando" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => marcarTodos('PRESENTE')}>
              Marcar todos como presentes
            </Button>
            <Button size="sm" variant="outline" onClick={() => marcarTodos('AUSENTE')}>
              Marcar todos ausentes
            </Button>
          </div>
        </div>

        <ul className="divide-y overflow-hidden rounded-lg border">
          {visiveis.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">Nenhum catequizando encontrado.</li>}
          {visiveis.map((c) => {
            const status = presencas.get(c.id);
            return (
              <li key={c.id} className={`space-y-2 border-l-4 p-3 ${LINHA[status ?? 'NENHUM']}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground" aria-hidden>
                    {iniciais(c.nome)}
                  </span>
                  <div className="min-w-40 flex-1">
                    <p className="font-medium leading-tight">{c.nome}</p>
                    <p className="text-xs text-muted-foreground">Nº {c.numero}{status ? '' : ' · sem marcação'}</p>
                  </div>
                  <div role="group" aria-label={`Situação de ${c.nome}`} className="grid w-full grid-cols-3 gap-1.5 sm:w-auto">
                    {OPCOES.map((o) => {
                      const Icone = o.icone;
                      return (
                        <button
                          key={o.valor}
                          type="button"
                          aria-pressed={status === o.valor}
                          onClick={() => marcar(c.id, o.valor)}
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors ${status === o.valor ? o.ativo : 'bg-background text-muted-foreground hover:bg-muted'}`}
                        >
                          <Icone className="h-4 w-4" aria-hidden />
                          {o.rotulo}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {status === 'JUSTIFICADO' && (
                  <div className="sm:pl-12">
                    <Label htmlFor={`motivo-${c.id}`} className="text-xs">
                      Motivo da justificativa{jaJustificados.has(c.id) ? ' (opcional: já registrado)' : ' *'}
                    </Label>
                    <Input
                      id={`motivo-${c.id}`}
                      maxLength={500}
                      placeholder="Ex.: doença, viagem em família..."
                      value={motivos.get(c.id) ?? ''}
                      onChange={(e) => setMotivos(new Map(motivos).set(c.id, e.target.value))}
                      className="mt-1 bg-background"
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-wrap items-center justify-between gap-3 rounded-b-lg border-t bg-card px-6 py-3">
          <p className="text-sm text-muted-foreground">
            {marcados} de {total} marcados · quem ficar sem marcação continua pendente.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCancel} disabled={loading}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={loading || marcados === 0}>
              {loading ? 'Salvando...' : 'Salvar chamada'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
