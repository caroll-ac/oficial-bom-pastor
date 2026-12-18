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
import { FrequenciaTable, FrequenciaStats, FrequenciaFilters } from '@/components/frequencia';
import { useFrequencia } from '@/hooks/useFrequencia';
import { AlertCircle, ArrowLeft } from 'lucide-react';

interface Turma {
  id: string;
  nome: string;
  local: string;
}

export function AnalisarFrequenciaPage() {
  const navigate = useNavigate();
  const { loading, error, frequencias, listarFrequenciaTurma } = useFrequencia();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaId, setTurmaId] = useState<string>('');
  const [turmasLoading, setTurmasLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' | 'TODOS'>('TODOS');

  useEffect(() => {
    carregarTurmas();
  }, []);

  useEffect(() => {
    if (turmaId) {
      carregarFrequencias();
    }
  }, [turmaId]);

  const carregarTurmas = async () => {
    try {
      setTurmasLoading(true);
      const response = await fetch('/api/turmas', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Erro ao carregar turmas');

      const data = await response.json();
      setTurmas(data);
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarFrequencias = async () => {
    if (!turmaId) return;
    try {
      await listarFrequenciaTurma(turmaId);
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
      totalAulas: new Set(frequencias.map((f) => f.encontroId)).size,
      totalPresentes: statusCount.PRESENTE || 0,
      totalAusentes: statusCount.AUSENTE || 0,
      totalJustificados: statusCount.JUSTIFICADO || 0,
      percentualPresenca: total > 0 ? ((statusCount.PRESENTE || 0) / total) * 100 : 0,
      percentualFaltas: total > 0 ? ((statusCount.AUSENTE || 0) / total) * 100 : 0,
      percentualJustificados: total > 0 ? ((statusCount.JUSTIFICADO || 0) / total) * 100 : 0,
    };
  };

  const stats = calcularEstatisticas();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Analisar Frequência</h1>
          <p className="text-gray-600 text-sm">Visualize e gerencie a frequência das turmas</p>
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
          <CardTitle>Seleção de Turma</CardTitle>
        </CardHeader>
        <CardContent>
          <Select value={turmaId} onValueChange={setTurmaId} disabled={turmasLoading}>
            <SelectTrigger>
              <SelectValue placeholder={turmasLoading ? 'Carregando...' : 'Selecione uma turma'} />
            </SelectTrigger>
            <SelectContent>
              {turmas.map((turma) => (
                <SelectItem key={turma.id} value={turma.id}>
                  {turma.nome} ({turma.local})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {turmaId && (
        <>
          <FrequenciaFilters
            turmas={turmas}
            onFilterChange={(filters) => setFilterStatus(filters.status as any || 'TODOS')}
            loading={loading}
            showTurmaFilter={false}
            showStatusFilter={true}
            showDateFilter={false}
            showCatequizandoFilter={false}
          />

          <FrequenciaStats stats={stats} titulo="Estatísticas da Turma" showChart={true} />

          <FrequenciaTable
            frequencias={frequencias as any}
            loading={loading}
            filterStatus={filterStatus}
            sortBy="catequizando"
          />
        </>
      )}
    </div>
  );
}
