import { fetchWithAuth } from '@/lib/api';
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
  const { loading, error, frequencias, estatisticas, listarFrequenciaTurma, carregarEstatisticasTurma } = useFrequencia();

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
      const response = await fetchWithAuth('/api/turmas?limit=100');

      if (!response.ok) throw new Error('Erro ao carregar turmas');

      const data = await response.json();
      // a API devolve { total, turmas }
      setTurmas(Array.isArray(data) ? data : (data?.turmas ?? []));
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarFrequencias = async () => {
    if (!turmaId) return;
    try {
      await Promise.all([listarFrequenciaTurma(turmaId), carregarEstatisticasTurma(turmaId)]);
    } catch (err) {
      console.error('Erro ao carregar frequências:', err);
    }
  };

  // Estatísticas vêm do servidor (toda a turma), e não da página de registros exibida na tabela.
  const calcularEstatisticas = () => ({
    totalAulas: estatisticas?.totalEncontros ?? 0,
    totalPresentes: estatisticas?.presentes ?? 0,
    totalAusentes: estatisticas?.ausentes ?? 0,
    totalJustificados: estatisticas?.justificados ?? 0,
    percentualPresenca: estatisticas?.percentualPresenca ?? 0,
    percentualFaltas: estatisticas?.percentualFaltas ?? 0,
    percentualJustificados: estatisticas?.percentualJustificados ?? 0,
  });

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

          {estatisticas && (
            <Card>
              <CardContent className="pt-6 text-sm text-gray-700 flex flex-wrap gap-x-6 gap-y-1">
                <span>Chamadas concluídas: {estatisticas.chamadas.concluidas}</span>
                <span>Parciais: {estatisticas.chamadas.parciais}</span>
                <span>Pendentes: {estatisticas.chamadas.pendentes}</span>
                {estatisticas.encontrosCancelados > 0 && <span>Encontros cancelados: {estatisticas.encontrosCancelados}</span>}
              </CardContent>
            </Card>
          )}

          <FrequenciaTable
            frequencias={
              frequencias.map((f) => ({ ...f, dataRegistro: f.dataRegistro ?? f.encontroData ?? '' })) as any
            }
            loading={loading}
            filterStatus={filterStatus}
            sortBy="catequizando"
          />
        </>
      )}
    </div>
  );
}
