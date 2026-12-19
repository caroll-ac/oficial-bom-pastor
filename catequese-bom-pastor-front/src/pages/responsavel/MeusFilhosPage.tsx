import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, ArrowLeft, Loader2, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';

interface Filho {
  id: string;
  nome: string;
  dataNascimento: string;
  situacao: string;
  etapa: { id: string; nome: string };
  turma: { id: string; nome: string } | null;
  turmaId: string | null;
}

export function MeusFilhosPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

  const [filhos, setFilhos] = useState<Filho[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    carregarFilhos();
  }, []);

  const carregarFilhos = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await api.get('/api/responsaveis/filhos/meus-filhos');
      if (!response.ok) {
        const corpo = await response.json().catch(() => null);
        throw new Error(corpo?.message || 'Falha ao carregar seus filhos');
      }
      const data = await response.json();
      setFilhos(Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error('Erro ao carregar filhos:', error);
      setError(error.message || 'Falha ao carregar seus filhos');
      toast({
        title: 'Erro',
        description: 'Falha ao carregar dados dos filhos',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (situacao: string) => {
    const colors: Record<string, string> = {
      ATIVO: 'bg-green-100 text-green-800',
      INATIVO: 'bg-gray-100 text-gray-800',
      SUSPENSO: 'bg-yellow-100 text-yellow-800',
      DESISTENTE: 'bg-red-100 text-red-800',
    };
    return colors[situacao] || 'bg-gray-100 text-gray-800';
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
          onClick={() => navigate('/responsavel')}
          className="mb-4"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Button>
        <h1 className="text-3xl font-bold">Meus Filhos em Catequese</h1>
        <p className="mt-2 text-gray-600">
          Acompanhe o progresso de seus filhos nas turmas e encontros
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
      ) : filhos.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-semibold">Nenhum filho registrado</h3>
            <p className="text-sm text-muted-foreground">
              Você não possui filhos registrados no sistema
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {/* Cards de resumo */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Total de Filhos</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{filhos.length}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Em Turma</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {filhos.filter((f) => f.turmaId).length}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Sem Turma</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">
                  {filhos.filter((f) => !f.turmaId).length}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabela de filhos */}
          <Card>
            <CardHeader>
              <CardTitle>Detalhes dos Filhos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Data de Nascimento</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Turma</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filhos.map((filho) => (
                      <TableRow key={filho.id}>
                        <TableCell className="font-medium">{filho.nome}</TableCell>
                        <TableCell>{formatarData(filho.dataNascimento)}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{filho.etapa?.nome}</Badge>
                        </TableCell>
                        <TableCell>
                          {filho.turma ? (
                            <Badge className="bg-blue-100 text-blue-800">
                              {filho.turma.nome}
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Sem turma</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge className={getStatusColor(filho.situacao)}>
                            {filho.situacao}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              navigate(`/pais/frequencia/${filho.id}`)
                            }
                          >
                            Ver Frequência
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
      </div>
      )}
    </div>
  );
}
