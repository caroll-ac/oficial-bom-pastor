import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useEncontros, EncontroCatequetico } from '@/hooks/useEncontros';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function DetalhesEncontroPage() {
  const navigate = useNavigate();
  // Tela compartilhada: a rota define o perfil (/catequista, /coordenador ou /pais) e a API filtra os dados.
  const listaRota = `/${useLocation().pathname.split('/')[1]}/encontros`;
  const ehResponsavel = listaRota.startsWith('/pais');
  const { id } = useParams<{ id: string }>();
  const { loading, error, encontroAtual, obterEncontro } = useEncontros();
  const [encontro, setEncontro] = useState<EncontroCatequetico | null>(null);

  useEffect(() => {
    if (id) {
      carregarEncontro();
    }
  }, [id]);

  const carregarEncontro = async () => {
    try {
      if (id) {
        const data = await obterEncontro(id);
        setEncontro(data);
      }
    } catch (err) {
      console.error('Erro ao carregar encontro:', err);
    }
  };

  if (loading) {
    return (
      <DashboardShell title="Encontro" description="Detalhes e frequência do encontro.">
        <p className="text-gray-500 text-center">Carregando...</p>
      </DashboardShell>
    );
  }

  if (error || !encontro) {
    return (
      <DashboardShell title="Encontro" description="Detalhes e frequência do encontro.">
        <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <span className="text-red-700">{error || 'Encontro não encontrado'}</span>
        </div>
        <Button
          className="mt-4"
          onClick={() => navigate(listaRota)}
        >
          Voltar
        </Button>
      </DashboardShell>
    );
  }

  const presentes = encontro.frequencias?.filter((f) => f.status === 'PRESENTE').length || 0;
  const ausentes = encontro.frequencias?.filter((f) => f.status === 'AUSENTE').length || 0;
  const justificados = encontro.frequencias?.filter((f) => f.status === 'JUSTIFICADO').length || 0;
  const total = encontro.totalParticipantes || 0;

  return (
    <DashboardShell title="Encontro" description="Detalhes e frequência do encontro.">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigate(listaRota)}
        className="mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Voltar
      </Button>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{encontro.tema}</CardTitle>
          <p className="text-sm text-gray-600">
            {format(new Date(encontro.data), 'eeee, dd MMMM yyyy HH:mm', {
              locale: ptBR,
            })}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-semibold text-gray-600">Turma</p>
              <p className="text-lg">{encontro.turma?.nome || '-'}</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-600">Local</p>
              <p className="text-lg">{encontro.turma?.local || encontro.local || '-'}</p>
            </div>
            {encontro.conteudo && (
              <div>
                <p className="text-sm font-semibold text-gray-600">Conteúdo</p>
                <p className="text-lg">{encontro.conteudo.titulo}</p>
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-gray-600">Etapa</p>
              <p className="text-lg">{encontro.turma?.etapa?.nome || '-'}</p>
            </div>
          </div>

          {encontro.observacoes && (
            <div>
              <p className="text-sm font-semibold text-gray-600">Observações</p>
              <p className="text-gray-700">{encontro.observacoes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {!ehResponsavel && (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Presentes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{presentes}</div>
            {total > 0 && (
              <p className="text-xs text-gray-600">
                {Math.round((presentes / total) * 100)}%
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Ausentes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{ausentes}</div>
            {total > 0 && (
              <p className="text-xs text-gray-600">
                {Math.round((ausentes / total) * 100)}%
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Justificados</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{justificados}</div>
            {total > 0 && (
              <p className="text-xs text-gray-600">
                {Math.round((justificados / total) * 100)}%
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      )}

      {encontro.frequencias && encontro.frequencias.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{ehResponsavel ? 'Frequência dos meus filhos' : 'Frequências'}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Catequizando</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {encontro.frequencias.map((freq, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{freq.nomeCatequizando ?? freq.catequizandoId}</TableCell>
                      <TableCell>
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-semibold ${
                            freq.status === 'PRESENTE'
                              ? 'bg-green-100 text-green-700'
                              : freq.status === 'AUSENTE'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          {freq.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
