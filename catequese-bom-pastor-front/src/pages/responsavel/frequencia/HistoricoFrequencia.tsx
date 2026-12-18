import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { FrequenciaTable, FrequenciaStats } from '@/components/frequencia';
import { useFrequencia } from '@/hooks/useFrequencia';
import { AlertCircle, ArrowLeft } from 'lucide-react';

interface Catequizando {
  id: string;
  nome: string;
  etapa: string;
  turmaId: string;
  turmaNome: string;
}

interface Frequencia {
  id: string;
  catequizandoId: string;
  catequizandoNome: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  dataRegistro: string;
  justificativa?: string;
}

export function HistoricoFrequenciaPage() {
  const navigate = useNavigate();
  const { loading, error, listarFrequenciaCatequizando } = useFrequencia();

  const [catequizandos, setCatequizandos] = useState<Catequizando[]>([]);
  const [catequizandoId, setCatequizandoId] = useState<string>('');
  const [frequencias, setFrequencias] = useState<Frequencia[]>([]);
  const [catequizandosLoading, setCatequizandosLoading] = useState(true);

  useEffect(() => {
    carregarCatequizandos();
  }, []);

  useEffect(() => {
    if (catequizandoId) {
      carregarFrequencias();
    }
  }, [catequizandoId]);

  const carregarCatequizandos = async () => {
    try {
      setCatequizandosLoading(true);
      const response = await fetch('/api/catequizandos/meus', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Erro ao carregar catequizandos');

      const data = await response.json();
      setCatequizandos(data);
    } catch (err) {
      console.error('Erro ao carregar catequizandos:', err);
    } finally {
      setCatequizandosLoading(false);
    }
  };

  const carregarFrequencias = async () => {
    if (!catequizandoId) return;
    try {
      const data = await listarFrequenciaCatequizando(catequizandoId);
      setFrequencias(data as any);
    } catch (err) {
      console.error('Erro ao carregar frequências:', err);
    }
  };

  const calcularEstatisticas = () => {
    if (!frequencias || frequencias.length === 0) {
      return {
        totalAulas: 0,
        totalPresentes: 0,
        totalAusentes: 0,
        totalJustificados: 0,
        percentualPresenca: 0,
        percentualFaltas: 0,
        percentualJustificados: 0,
      };
    }

    const statusCount = frequencias.reduce(
      (acc, freq) => {
        acc[freq.status] = (acc[freq.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const total = frequencias.length;

    return {
      totalAulas: total,
      totalPresentes: statusCount.PRESENTE || 0,
      totalAusentes: statusCount.AUSENTE || 0,
      totalJustificados: statusCount.JUSTIFICADO || 0,
      percentualPresenca: total > 0 ? ((statusCount.PRESENTE || 0) / total) * 100 : 0,
      percentualFaltas: total > 0 ? ((statusCount.AUSENTE || 0) / total) * 100 : 0,
      percentualJustificados: total > 0 ? ((statusCount.JUSTIFICADO || 0) / total) * 100 : 0,
    };
  };

  const stats = calcularEstatisticas();
  const catequizandoSelecionado = catequizandos.find((c) => c.id === catequizandoId);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Histórico de Frequência</h1>
          <p className="text-gray-600 text-sm">Acompanhe a assiduidade do seu filho</p>
        </div>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6 text-red-800 flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            {error}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Seleção do Catequizando</CardTitle>
        </CardHeader>
        <CardContent>
          <Select value={catequizandoId} onValueChange={setCatequizandoId} disabled={catequizandosLoading}>
            <SelectTrigger>
              <SelectValue placeholder={catequizandosLoading ? 'Carregando...' : 'Selecione um catequizando'} />
            </SelectTrigger>
            <SelectContent>
              {catequizandos.map((catequizando) => (
                <SelectItem key={catequizando.id} value={catequizando.id}>
                  {catequizando.nome} - {catequizando.turmaNome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {catequizandoSelecionado && (
        <>
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="pt-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-gray-600 font-medium">Catequizando</div>
                  <div className="text-lg font-semibold">{catequizandoSelecionado.nome}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-600 font-medium">Turma</div>
                  <div className="text-lg font-semibold">{catequizandoSelecionado.turmaNome}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-600 font-medium">Etapa</div>
                  <div className="text-lg font-semibold">{catequizandoSelecionado.etapa}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          <FrequenciaStats stats={stats} titulo="Sua Assiduidade" showChart={false} />

          {frequencias.length > 0 ? (
            <FrequenciaTable
              frequencias={frequencias as any}
              loading={loading}
              sortBy="data"
              filterStatus="TODOS"
            />
          ) : (
            <Card>
              <CardContent className="pt-6 text-center text-gray-500">
                {loading ? 'Carregando histórico...' : 'Nenhum registro de frequência'}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {catequizandoId && catequizandos.length === 0 && !catequizandosLoading && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="pt-6 text-yellow-800 flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            Você não possui filhos matriculados no sistema
          </CardContent>
        </Card>
      )}
    </div>
  );
}
