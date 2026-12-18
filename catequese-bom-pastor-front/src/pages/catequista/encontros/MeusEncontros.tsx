import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EncontroTable, EncontroStats } from '@/components/encontros';
import { useEncontros } from '@/hooks/useEncontros';
import { AlertCircle, ArrowLeft } from 'lucide-react';

export function CatequistaEncontrosPage() {
  const navigate = useNavigate();
  const { loading, error, encontros, stats, listarEncontros, obterEstatisticas } = useEncontros();

  const [turmaId, setTurmaId] = useState<string>('');
  const [turmas, setTurmas] = useState<Array<{ id: string; nome: string }>>([]);
  const [turmasLoading, setTurmasLoading] = useState(true);

  useEffect(() => {
    carregarTurmas();
    carregarEstatisticas();
  }, []);

  useEffect(() => {
    if (turmaId) {
      carregarEncontros();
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
      setTurmas(Array.isArray(data) ? data : data.turmas || []);
      
      // Selecionar primeira turma por padrão
      if (Array.isArray(data) && data.length > 0) {
        setTurmaId(data[0].id);
      } else if (data.turmas && data.turmas.length > 0) {
        setTurmaId(data.turmas[0].id);
      }
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarEncontros = async () => {
    try {
      await listarEncontros(turmaId);
    } catch (err) {
      console.error('Erro ao carregar encontros:', err);
    }
  };

  const carregarEstatisticas = async () => {
    try {
      await obterEstatisticas();
    } catch (err) {
      console.error('Erro ao carregar estatísticas:', err);
    }
  };

  const handleViewEncontro = (encontroId: string) => {
    navigate(`/catequista/encontros/${encontroId}`);
  };

  return (
    <div className="container mx-auto py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/catequista')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar
          </Button>
          <h1 className="text-3xl font-bold">Meus Encontros</h1>
        </div>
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

      <Card>
        <CardHeader>
          <CardTitle>Encontros de Catequese</CardTitle>
          <p className="text-sm text-gray-600 mt-2">
            Visualize todos os encontros das suas turmas
          </p>
        </CardHeader>
        <CardContent>
          <EncontroTable
            encontros={encontros}
            onView={handleViewEncontro}
            isLoading={loading || turmasLoading}
            canEdit={false}
            canDelete={false}
          />
        </CardContent>
      </Card>
    </div>
  );
}
