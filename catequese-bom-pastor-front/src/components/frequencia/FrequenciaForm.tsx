import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { AlertCircle, CheckCircle } from 'lucide-react';

interface Catequizando {
  id: string;
  nome: string;
}

interface Presenca {
  catequizandoId: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
}

interface FrequenciaFormProps {
  encontroId: string;
  catequizandos: Catequizando[];
  onSubmit: (presencas: Presenca[]) => Promise<void>;
  onCancel: () => void;
  loading?: boolean;
  initialPresencas?: Presenca[];
}

export function FrequenciaForm({
  encontroId,
  catequizandos,
  onSubmit,
  onCancel,
  loading = false,
  initialPresencas = [],
}: FrequenciaFormProps) {
  const [presencas, setPresencas] = useState<Map<string, 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO'>>(
    new Map(initialPresencas.map((p) => [p.catequizandoId, p.status])),
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleStatusChange = (catequizandoId: string, status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO') => {
    const novasPresencas = new Map(presencas);
    novasPresencas.set(catequizandoId, status);
    setPresencas(novasPresencas);
  };

  const handleSubmit = async () => {
    setError(null);
    setSuccess(false);

    try {
      const presencasArray = Array.from(presencas.entries()).map(([catequizandoId, status]) => ({
        catequizandoId,
        status,
      }));

      if (presencasArray.length === 0) {
        throw new Error('Nenhum catequizando foi marcado');
      }

      await onSubmit(presencasArray);
      setSuccess(true);
      setTimeout(() => {
        setPresencas(new Map());
        setSuccess(false);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar frequência');
    }
  };

  const marcarTodos = (status: 'PRESENTE' | 'AUSENTE') => {
    const novasPresencas = new Map<string, 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO'>();
    catequizandos.forEach((c) => {
      novasPresencas.set(c.id, status);
    });
    setPresencas(novasPresencas);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar Frequência</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 flex items-center gap-2">
            <CheckCircle className="h-4 w-4" />
            Frequência registrada com sucesso!
          </div>
        )}

        <div className="flex gap-2 justify-end text-xs">
          <Button size="sm" variant="outline" onClick={() => marcarTodos('PRESENTE')}>
            Marcar Todos Presentes
          </Button>
          <Button size="sm" variant="outline" onClick={() => marcarTodos('AUSENTE')}>
            Marcar Todos Ausentes
          </Button>
        </div>

        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Catequizando</th>
                <th className="px-4 py-2 text-center font-medium">Presente</th>
                <th className="px-4 py-2 text-center font-medium">Ausente</th>
                <th className="px-4 py-2 text-center font-medium">Justificado</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {catequizandos.map((catequizando) => {
                const status = presencas.get(catequizando.id);
                return (
                  <tr key={catequizando.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2">{catequizando.nome}</td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="radio"
                        name={`status-${catequizando.id}`}
                        value="PRESENTE"
                        checked={status === 'PRESENTE'}
                        onChange={() => handleStatusChange(catequizando.id, 'PRESENTE')}
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="radio"
                        name={`status-${catequizando.id}`}
                        value="AUSENTE"
                        checked={status === 'AUSENTE'}
                        onChange={() => handleStatusChange(catequizando.id, 'AUSENTE')}
                      />
                    </td>
                    <td className="px-4 py-2 text-center">
                      <input
                        type="radio"
                        name={`status-${catequizando.id}`}
                        value="JUSTIFICADO"
                        checked={status === 'JUSTIFICADO'}
                        onChange={() => handleStatusChange(catequizando.id, 'JUSTIFICADO')}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-3 gap-2 text-sm">
          <div className="bg-green-50 p-2 rounded">
            <div className="text-xs text-gray-600">Presentes</div>
            <div className="text-lg font-bold text-green-700">
              {Array.from(presencas.values()).filter((s) => s === 'PRESENTE').length}
            </div>
          </div>
          <div className="bg-red-50 p-2 rounded">
            <div className="text-xs text-gray-600">Ausentes</div>
            <div className="text-lg font-bold text-red-700">
              {Array.from(presencas.values()).filter((s) => s === 'AUSENTE').length}
            </div>
          </div>
          <div className="bg-yellow-50 p-2 rounded">
            <div className="text-xs text-gray-600">Justificados</div>
            <div className="text-lg font-bold text-yellow-700">
              {Array.from(presencas.values()).filter((s) => s === 'JUSTIFICADO').length}
            </div>
          </div>
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={loading || presencas.size === 0}>
            {loading ? 'Registrando...' : 'Registrar Frequência'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
