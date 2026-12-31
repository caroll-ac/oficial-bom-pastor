import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface FrequenciaStats {
  totalAulas: number;
  totalPresentes: number;
  totalAusentes: number;
  totalJustificados: number;
  percentualPresenca: number;
  percentualFaltas: number;
  percentualJustificados: number;
}

interface FrequenciaStatsProps {
  stats: FrequenciaStats;
  titulo?: string;
  showChart?: boolean;
}

export function FrequenciaStats({ stats, titulo = 'Estatísticas de Frequência', showChart = true }: FrequenciaStatsProps) {
  const chartData = [
    {
      nome: 'Resumo',
      Presentes: stats.totalPresentes,
      Ausentes: stats.totalAusentes,
      Justificados: stats.totalJustificados,
    },
  ];

  const getStatusColor = (percentage: number): string => {
    if (percentage >= 80) return 'text-green-700 bg-green-50';
    if (percentage >= 60) return 'text-yellow-700 bg-yellow-50';
    return 'text-red-700 bg-red-50';
  };

  const getPercentageColor = (percentage: number): string => {
    if (percentage >= 80) return '#10b981';
    if (percentage >= 60) return '#f59e0b';
    return '#ef4444';
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{titulo}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className={`p-4 rounded-lg ${getStatusColor(stats.percentualPresenca)}`}>
              <div className="text-xs font-semibold opacity-70">Presentes</div>
              <div className="text-2xl font-bold">{stats.totalPresentes}</div>
              <div className="text-xs mt-1">{stats.percentualPresenca.toFixed(1)}%</div>
            </div>

            <div className="p-4 rounded-lg bg-red-50 text-red-700">
              <div className="text-xs font-semibold opacity-70">Ausentes</div>
              <div className="text-2xl font-bold">{stats.totalAusentes}</div>
              <div className="text-xs mt-1">{stats.percentualFaltas.toFixed(1)}%</div>
            </div>

            <div className="p-4 rounded-lg bg-yellow-50 text-yellow-700">
              <div className="text-xs font-semibold opacity-70">Justificados</div>
              <div className="text-2xl font-bold">{stats.totalJustificados}</div>
              <div className="text-xs mt-1">{stats.percentualJustificados.toFixed(1)}%</div>
            </div>

            <div className="p-4 rounded-lg bg-blue-50 text-blue-700">
              <div className="text-xs font-semibold opacity-70">Total de Aulas</div>
              <div className="text-2xl font-bold">{stats.totalAulas}</div>
              <div className="text-xs mt-1 opacity-0">—</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {showChart && (
        <Card>
          <CardHeader>
            <CardTitle>Visualização</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="nome" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="Presentes" fill="#10b981" />
                <Bar dataKey="Ausentes" fill="#ef4444" />
                <Bar dataKey="Justificados" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
