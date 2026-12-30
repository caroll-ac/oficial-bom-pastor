import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useEncontros, EncontroCatequetico } from '@/hooks/useEncontros';
import { AlertCircle, ArrowLeft, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AvisoConfiabilidade } from '@/components/frequencia/ConfiabilidadeChamada';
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
  const [filtro, setFiltro] = useState<'TODOS' | 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO'>('TODOS');
  const [busca, setBusca] = useState('');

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
  const registrados = presentes + ausentes + justificados;
  const pctPresenca = registrados ? Math.round((presentes / registrados) * 100) : null;
  const visiveis = (encontro.frequencias ?? []).filter(
    (f) =>
      (filtro === 'TODOS' || f.status === filtro) &&
      (f.nomeCatequizando ?? '').toLowerCase().includes(busca.trim().toLowerCase()),
  );
  const chips: [typeof filtro, string, number][] = [
    ['TODOS', 'Todos', registrados],
    ['PRESENTE', 'Presentes', presentes],
    ['AUSENTE', 'Faltas', ausentes],
    ['JUSTIFICADO', 'Justificadas', justificados],
  ];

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
          <CardTitle className="flex flex-wrap items-center gap-2">
            {encontro.tema}
            {encontro.cancelado && <Badge variant="destructive">Cancelado</Badge>}
          </CardTitle>
          <p className="text-sm text-gray-600">
            {format(new Date(encontro.data), 'eeee, dd MMMM yyyy HH:mm', {
              locale: ptBR,
            })}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {encontro.cancelado && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <p className="font-semibold">Encontro cancelado</p>
              <p>Motivo: {encontro.motivoCancelamento || 'não informado'}</p>
              <p className="mt-1 text-xs">
                A data original e a frequência já registrada foram preservadas. Um encontro cancelado não pode ser editado.
              </p>
            </div>
          )}
          <AvisoConfiabilidade chamada={encontro.chamada} />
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

          {(encontro.cancelado ? encontro.observacoesOriginais : encontro.observacoes) && (
            <div>
              <p className="text-sm font-semibold text-gray-600">Observações</p>
              <p className="text-gray-700">{encontro.cancelado ? encontro.observacoesOriginais : encontro.observacoes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {!ehResponsavel && pctPresenca !== null && (
        <Card className="mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Resumo de frequência</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="mb-1 flex justify-between text-sm">
              <span>Presença</span>
              <span className="font-semibold">{pctPresenca}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-200">
              <div className={`h-full ${pctPresenca < 75 ? 'bg-red-500' : pctPresenca < 85 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${pctPresenca}%` }} />
            </div>
          </CardContent>
        </Card>
      )}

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
            {!ehResponsavel && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {chips.map(([valor, rotulo, qtd]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setFiltro(valor)}
                    aria-pressed={filtro === valor}
                    className={`rounded-full border px-3 py-1 text-sm ${filtro === valor ? 'bg-primary text-primary-foreground' : 'bg-background'}`}
                  >
                    {rotulo} ({qtd})
                  </button>
                ))}
                <div className="relative ml-auto min-w-48 flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
                  <Input className="pl-9" placeholder="Buscar catequizando" aria-label="Buscar catequizando" value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>
              </div>
            )}
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Catequizando</TableHead>
                    <TableHead>Status</TableHead>
                    {!ehResponsavel && <TableHead>Motivo</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visiveis.map((freq, idx) => (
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
                          {freq.status === 'PRESENTE' ? 'Presente' : freq.status === 'AUSENTE' ? 'Falta' : 'Justificada'}
                        </span>
                      </TableCell>
                      {!ehResponsavel && (
                        <TableCell className="text-sm text-gray-700">{freq.status === 'JUSTIFICADO' ? (freq.motivo || 'Não informado') : '—'}</TableCell>
                      )}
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
