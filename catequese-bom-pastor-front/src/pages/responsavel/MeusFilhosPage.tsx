import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/layout/PageStates';
import { PARENT_NAV_ITEMS } from '@/lib/sidebarNavItems';
import { API_ROUTES } from '@/lib/routes';

interface Filho {
  id: string;
  nome: string;
  dataNascimento: string;
  situacao: string;
  etapa: { id: string; nome: string };
  turma: { id: string; nome: string } | null;
  turmaId: string | null;
  matricula?: { status: string; etapa: string } | null;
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
      const lista: Filho[] = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [];
      // Situação da matrícula vem de outra rota; se ela falhar, a lista principal continua válida.
      try {
        const extra = await api.get(`${API_ROUTES.renovacoes}/me`);
        if (extra.ok) {
          const corpo: { catequizandos?: Array<{ id: string; matricula: { status: string; etapa: string } | null }> } = await extra.json();
          const porId = new Map((corpo.catequizandos ?? []).map((c) => [String(c.id), c.matricula]));
          lista.forEach((f) => { f.matricula = porId.get(String(f.id)) ?? null; });
        }
      } catch { /* informação complementar */ }
      setFilhos(lista);
    } catch (err) {
      console.error('Erro ao carregar filhos:', err);
      setError(err instanceof Error && err.message ? err.message : 'Falha ao carregar seus filhos');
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
    <DashboardShell items={PARENT_NAV_ITEMS} title="Meus filhos" description="Turma, matrícula e frequência de cada filho.">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/pais')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar ao painel
        </Button>
      </div>

      {error && <ErrorState message={error} />}

      {loading ? (
        <LoadingState label="Carregando seus filhos..." />
      ) : filhos.length === 0 ? (
        <EmptyState icon={Users} title="Nenhum filho registrado" description="Você não possui filhos vinculados à sua conta. Entre em contato com a secretaria." />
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
                      <TableHead className="hidden md:table-cell">Data de Nascimento</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Turma</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead className="hidden lg:table-cell">Matrícula</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filhos.map((filho) => (
                      <TableRow key={filho.id}>
                        <TableCell className="font-medium">{filho.nome}</TableCell>
                        <TableCell className="hidden md:table-cell">{formatarData(filho.dataNascimento)}</TableCell>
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
                        <TableCell className="hidden lg:table-cell">{filho.matricula ? filho.matricula.status : '—'}</TableCell>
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
          <div>
            <Button asChild variant="outline"><Link to="/pais/renovacao">Solicitar ou acompanhar rematrícula</Link></Button>
          </div>
      </div>
      )}
    </DashboardShell>
  );
}
