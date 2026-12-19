import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { AlertCircle, ArrowLeft, Loader2, TrendingUp } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';

interface FrequenciaRecord {
  id: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  data: string;
  tema?: string | null;
  turma?: { id: string; nome: string } | null;
  justificativa?: { motivo: string; status?: string | null } | null;
}

interface FrequenciaStats {
  total: number;
  presentes: number;
  ausentes: number;
  justificados: number;
  percentualPresenca: number;
}

export function FrequenciaFilhoPage() {
  const navigate = useNavigate();
  const { filhoId } = useParams<{ filhoId: string }>();
  const { toast } = useToast();
  const { user } = useAuth();

  const [frequencias, setFrequencias] = useState<FrequenciaRecord[]>([]);
  const [stats, setStats] = useState<FrequenciaStats>({
    total: 0,
    presentes: 0,
    ausentes: 0,
    justificados: 0,
    percentualPresenca: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nome, setNome] = useState('');

  useEffect(() => {
    if (filhoId) {
      carregarFrequencia();
    }
  }, [filhoId]);

  const carregarFrequencia = async () => {
    try {
      setLoading(true);
      setError(null);

      // Carregar frequência do filho
      const freqRes = await api.get(`/api/frequencia/catequizando/${filhoId}?limit=100`);
      if (!freqRes.ok) {
        const corpo = await freqRes.json().catch(() => null);
        throw new Error(
          freqRes.status === 403 ? 'Você não tem acesso à frequência deste catequizando' : corpo?.message || 'Falha ao carregar frequência',
        );
      }
      const freqData = await freqRes.json();
      const data = freqData.data?.frequencias || freqData.frequencias || [];
      setFrequencias(data);

      // Calcular estatísticas
      const stats: FrequenciaStats = {
        total: data.length,
        presentes: data.filter((f: any) => f.status === 'PRESENTE').length,
        ausentes: data.filter((f: any) => f.status === 'AUSENTE').length,
        justificados: data.filter((f: any) => f.status === 'JUSTIFICADO').length,
        percentualPresenca:
          data.length > 0
            ? Math.round(
                (data.filter((f: any) => f.status === 'PRESENTE').length / data.length) * 100,
              )
            : 0,
      };

      setStats(stats);

      // O nome do filho vem junto com a frequência (a rota já confere que o filho é do responsável)
      setNome(freqData.catequizando?.nome || 'Filho');
    } catch (error: any) {
      console.error('Erro ao carregar frequência:', error);
      setError(error.message || 'Falha ao carregar frequência');
      toast({
        title: 'Erro',
        description: 'Falha ao carregar dados de frequência',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PRESENTE: 'bg-green-100 text-green-800',
      AUSENTE: 'bg-red-100 text-red-800',
      JUSTIFICADO: 'bg-yellow-100 text-yellow-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      PRESENTE: 'Presente',
      AUSENTE: 'Ausente',
      JUSTIFICADO: 'Justificado',
    };
    return labels[status] || status;
  };

  const formatarData = (data: string) => {
    try {
      return new Date(data).toLocaleDateString('pt-BR');
    } catch {
      return data;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/responsavel/filhos')}
          className="mb-4"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Button>
        <h1 className="text-3xl font-bold">Frequência de {nome}</h1>
        <p className="mt-2 text-gray-600">
          Acompanhe a frequência do seu filho nos encontros
        </p>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle className="h-5 w-5" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <div className="grid gap-6">
          {/* Cards de Estatísticas */}
          <div className="grid gap-4 md:grid-cols-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Total de Encontros</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.total}</div>
              </CardContent>
            </Card>

            <Card className="border-green-200 bg-green-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-green-900">Presenças</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-700">{stats.presentes}</div>
              </CardContent>
            </Card>

            <Card className="border-red-200 bg-red-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-red-900">Ausências</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-700">{stats.ausentes}</div>
              </CardContent>
            </Card>

            <Card className="border-yellow-200 bg-yellow-50">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-yellow-900">
                  Justificadas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-700">{stats.justificados}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-1 text-sm font-medium">
                  <TrendingUp className="h-4 w-4" />
                  Taxa de Presença
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.percentualPresenca}%</div>
                <Progress
                  value={stats.percentualPresenca}
                  className="mt-2"
                />
              </CardContent>
            </Card>
          </div>

          {/* Tabela de Frequências */}
          <Card>
            <CardHeader>
              <CardTitle>Histórico de Encontros</CardTitle>
              <CardDescription>
                {frequencias.length} encontro(s) registrado(s)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {frequencias.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-dashed p-6 text-muted-foreground">
                  <AlertCircle className="h-5 w-5" />
                  Nenhum encontro registrado
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Turma</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Justificativa</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {frequencias.map((freq) => (
                        <TableRow key={freq.id}>
                          <TableCell className="font-medium">
                            {formatarData(freq.data)}
                          </TableCell>
                          <TableCell>{freq.turma?.nome ?? '—'}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(freq.status)}>
                              {getStatusLabel(freq.status)}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                            {freq.justificativa?.motivo || '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Dica */}
          <Card className="border-blue-200 bg-blue-50">
            <CardHeader>
              <CardTitle className="text-sm text-blue-900">Informação</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-blue-800">
              <p>
                Esta é uma visualização do histórico de presença do seu filho. Se tiver dúvidas
                sobre as faltas, entre em contato com o coordenador da catequese.
              </p>
            </CardContent>
          </Card>
      </div>
      )}
    </div>
  );
}
