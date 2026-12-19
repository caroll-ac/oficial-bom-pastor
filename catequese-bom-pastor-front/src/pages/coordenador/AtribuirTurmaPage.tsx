import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, ArrowLeft, Check, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';

interface Catequizando {
  id: string;
  nome: string;
  dataNascimento: string;
  turmaId: string | null;
  situacao: string;
  etapa: { id: string; nome: string } | null;
  turma: { id: string; nome: string } | null;
}

interface Turma {
  id: string;
  nome: string;
  etapa: { id: string; nome: string };
  _count?: { catequizandos: number };
}

export function AtribuirTurmaPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

  const [catequizandos, setCatequizandos] = useState<Catequizando[]>([]);
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filtroTurma, setFiltroTurma] = useState<string>('');

  // Filtro: apenas catequizandos sem turma
  const [apenassSemTurma, setApenassSemTurma] = useState(true);

  // Sem o filtro "apenas sem turma" a lista inclui quem já tem turma, o que permite transferir entre turmas.
  useEffect(() => {
    carregarDados();
  }, [apenassSemTurma]);

  const lerErro = async (response: Response, padrao: string) => {
    try {
      const corpo = await response.json();
      const mensagem = Array.isArray(corpo?.message) ? corpo.message.join(' ') : corpo?.message;
      return typeof mensagem === 'string' && mensagem ? mensagem : padrao;
    } catch {
      return padrao;
    }
  };

  const carregarDados = async () => {
    try {
      setLoading(true);
      const [catsRes, turmasRes] = await Promise.all([
        api.get(`/api/catequizandos?${apenassSemTurma ? 'semTurma=true&' : ''}limit=100`),
        api.get('/api/turmas?limit=100'),
      ]);

      if (!catsRes.ok || !turmasRes.ok) {
        throw new Error(await lerErro(!catsRes.ok ? catsRes : turmasRes, 'Falha ao carregar catequizandos e turmas'));
      }

      const catsData = await catsRes.json();
      const turmasData = await turmasRes.json();

      setCatequizandos(catsData.data?.catequizandos || catsData.catequizandos || []);
      setTurmas(turmasData.data?.turmas || turmasData.turmas || []);
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      toast({
        title: 'Erro',
        description: error instanceof Error ? error.message : 'Falha ao carregar catequizandos e turmas',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAssignTurma = async (catequizandoId: string, turmaId: string | null) => {
    try {
      setUpdating(catequizandoId);
      const response = await api.put(`/api/catequizandos/${catequizandoId}/turma`, {
        turmaId,
      });

      // fetchWithAuth não lança em 4xx/5xx: sem esta checagem uma recusa do servidor aparecia como sucesso.
      if (!response.ok) {
        throw new Error(await lerErro(response, 'Falha ao atribuir turma'));
      }

      toast({
        title: 'Sucesso',
        description: turmaId ? 'Turma atribuída com sucesso' : 'Catequizando removido da turma',
      });

      // Atualizar lista
      setCatequizandos((prev) =>
        prev.map((cat) =>
          cat.id === catequizandoId
            ? {
                ...cat,
                turmaId,
                turma: turmaId ? turmas.find((t) => t.id === turmaId) || null : null,
              }
            : cat,
        ),
      );
    } catch (error) {
      console.error('Erro ao atribuir turma:', error);
      toast({
        title: 'Erro',
        description: error instanceof Error ? error.message : 'Falha ao atribuir turma',
        variant: 'destructive',
      });
    } finally {
      setUpdating(null);
    }
  };

  let filtered = catequizandos;

  if (search) {
    filtered = filtered.filter((cat) => cat.nome.toLowerCase().includes(search.toLowerCase()));
  }

  if (apenassSemTurma) {
    filtered = filtered.filter((cat) => !cat.turmaId);
  }

  if (filtroTurma && filtroTurma !== 'all') {
    // Pode ser uma etapa
    filtered = filtered.filter((cat) => cat.turmaId === filtroTurma || cat.etapa?.id === filtroTurma);
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/coordenador')}
          className="mb-4"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Button>
        <h1 className="text-3xl font-bold">Atribuir Turmas aos Catequizandos</h1>
        <p className="mt-2 text-gray-600">
          Associe catequizandos aprovados às turmas apropriadas
        </p>
      </div>

      <div className="grid gap-6">
        {/* Filtros */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Filtros</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="text-sm font-medium">Buscar por nome</label>
              <Input
                placeholder="Nome do catequizando..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-sm font-medium flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={apenassSemTurma}
                  onChange={(e) => setApenassSemTurma(e.target.checked)}
                  className="rounded border-gray-300"
                />
                Apenas sem turma
              </label>
            </div>

            <div className="flex gap-2 items-end">
              <Button variant="outline" onClick={carregarDados} size="sm">
                Atualizar
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabela */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Catequizandos ({filtered.length})
            </CardTitle>
            <CardDescription>
              {filtered.length} de {catequizandos.length} catequizandos
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-dashed p-6 text-muted-foreground">
                <AlertCircle className="h-5 w-5" />
                Nenhum catequizando encontrado
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead>Turma Atual</TableHead>
                      <TableHead>Atribuir Turma</TableHead>
                      <TableHead>Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((cat) => (
                      <TableRow key={cat.id}>
                        <TableCell className="font-medium">{cat.nome}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{cat.etapa?.nome || '—'}</Badge>
                        </TableCell>
                        <TableCell>
                          {cat.turma ? (
                            <Badge className="bg-green-100 text-green-800">
                              {cat.turma.nome}
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Sem turma</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={cat.turmaId || 'none'}
                            onValueChange={(value) => {
                              const turmaId = value === 'none' ? null : value;
                              handleAssignTurma(cat.id, turmaId);
                            }}
                            disabled={updating === cat.id}
                          >
                            <SelectTrigger className="w-32">
                              <SelectValue placeholder="Selecione..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Sem turma</SelectItem>
                              {turmas
                                // só turmas da mesma etapa do catequizando (o servidor valida a compatibilidade)
                                .filter((turma) => !cat.etapa || turma.etapa?.id === cat.etapa.id)
                                .map((turma) => (
                                <SelectItem key={turma.id} value={turma.id}>
                                  {turma.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          {updating === cat.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : cat.turmaId ? (
                            <Check className="h-4 w-4 text-green-600" />
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
