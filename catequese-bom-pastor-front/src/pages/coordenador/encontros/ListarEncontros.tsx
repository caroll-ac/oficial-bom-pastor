import { fetchWithAuth } from '@/lib/api';
import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EncontroForm,
  EncontroTable,
  EncontroStats,
  EncontroFilters,
} from '@/components/encontros';
import { useEncontros, CriarEncontroInput } from '@/hooks/useEncontros';
import { AlertCircle, ArrowLeft, Plus } from 'lucide-react';

export function CoordenadorEncontrosPage() {
  const navigate = useNavigate();
  // Mesma tela para coordenação/administração e para o catequista; a API continua sendo quem autoriza.
  const ehCatequista = useLocation().pathname.startsWith('/catequista');
  const baseRota = ehCatequista ? '/catequista' : '/coordenador';
  const { loading, error, encontros, stats, listarEncontros, criarEncontro, atualizarEncontro, cancelarEncontro, obterEstatisticas } = useEncontros();

  const [turmas, setTurmas] = useState<Array<{ id: string; nome: string }>>([]);
  const [conteudos, setConteudos] = useState<Array<{ id: string; titulo: string }>>([]);
  const [turmasLoading, setTurmasLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [filters, setFilters] = useState<{ turmaId?: string }>({});

  useEffect(() => {
    carregarDados();
  }, []);

  useEffect(() => {
    carregarEncontros();
  }, [filters]);

  const carregarDados = async () => {
    try {
      setTurmasLoading(true);
      await Promise.all([
        carregarTurmas(),
        carregarConteudos(),
        obterEstatisticas(),
      ]);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarTurmas = async () => {
    try {
      const response = await fetchWithAuth('/api/turmas?limit=100');

      if (!response.ok) throw new Error('Erro ao carregar turmas');

      const data = await response.json();
      setTurmas(Array.isArray(data) ? data : data.turmas || []);
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    }
  };

  const carregarConteudos = async () => {
    try {
      const response = await fetchWithAuth('/api/encontros/conteudos');

      if (!response.ok) return;

      const data = await response.json();
      setConteudos(Array.isArray(data) ? data : data.conteudos || []);
    } catch (err) {
      console.error('Erro ao carregar conteúdos:', err);
    }
  };

  const carregarEncontros = async () => {
    try {
      await listarEncontros(filters.turmaId);
    } catch (err) {
      console.error('Erro ao carregar encontros:', err);
    }
  };

  const handleNovoEncontro = async (data: CriarEncontroInput) => {
    try {
      await criarEncontro(data);
      setShowDialog(false);
      await carregarEncontros();
    } catch (err) {
      console.error('Erro ao criar encontro:', err);
    }
  };

  const handleEditarEncontro = (encontroId: string) => {
    navigate(`${baseRota}/encontros/${encontroId}`);
  };

  const handleDeletarEncontro = async (encontroId: string) => {
    if (!confirm('Tem certeza que deseja cancelar este encontro?')) return;

    const motivo = window.prompt('Informe o motivo do cancelamento:')?.trim();
    if (!motivo) return;

    try {
      await cancelarEncontro(encontroId, { motivo });
      await carregarEncontros();
    } catch (err) {
      console.error('Erro ao deletar encontro:', err);
    }
  };

  return (
    <div className="container mx-auto py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(ehCatequista ? '/catequista' : '/coordenador/matriculas')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar
          </Button>
          <h1 className="text-3xl font-bold">Encontros Catequéticos</h1>
        </div>
        <Button onClick={() => setShowDialog(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Novo Encontro
        </Button>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <div className="mb-8">
        <EncontroStats stats={stats} isLoading={loading} />
      </div>

      <Card className="mb-6">
        <CardContent className="pt-6">
          <EncontroFilters
            turmas={turmas}
            isLoading={loading}
            onFilterChange={(newFilters) =>
              setFilters({ turmaId: newFilters.turmaId })
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Encontros</CardTitle>
          <p className="text-sm text-gray-600 mt-2">
            Gerencie todos os encontros de catequese
          </p>
        </CardHeader>
        <CardContent>
          <EncontroTable
            encontros={encontros}
            onEdit={handleEditarEncontro}
            onDelete={handleDeletarEncontro}
            isLoading={loading || turmasLoading}
            canEdit={true}
            canDelete={!ehCatequista}
          />
        </CardContent>
      </Card>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Encontro</DialogTitle>
            <DialogDescription>
              Crie um novo encontro catequético
            </DialogDescription>
          </DialogHeader>
          <EncontroForm
            turmas={turmas}
            conteudos={conteudos}
            onSubmit={handleNovoEncontro}
            onCancel={() => setShowDialog(false)}
            isLoading={loading}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
