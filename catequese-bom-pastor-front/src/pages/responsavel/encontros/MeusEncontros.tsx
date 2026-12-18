import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EncontroTable, EncontroStats } from '@/components/encontros';
import { useEncontros } from '@/hooks/useEncontros';
import { AlertCircle, ArrowLeft } from 'lucide-react';

export function ResponsavelEncontrosPage() {
  const navigate = useNavigate();
  const { loading, error, encontros, stats, listarEncontros, obterEstatisticas } = useEncontros();

  const [filhos, setFilhos] = useState<Array<{ id: string; nome: string; turmaId?: string }>>([]);
  const [filhosLoading, setFilhosLoading] = useState(true);

  useEffect(() => {
    carregarFilhosEEncontros();
  }, []);

  const carregarFilhosEEncontros = async () => {
    try {
      setFilhosLoading(true);
      await Promise.all([
        carregarFilhos(),
        listarEncontros(),
        obterEstatisticas(),
      ]);
    } finally {
      setFilhosLoading(false);
    }
  };

  const carregarFilhos = async () => {
    try {
      const response = await fetch('/api/responsavel/filhos', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) return;

      const data = await response.json();
      setFilhos(Array.isArray(data) ? data : data.filhos || []);
    } catch (err) {
      console.error('Erro ao carregar filhos:', err);
    }
  };

  const handleViewEncontro = (encontroId: string) => {
    navigate(`/responsavel/encontros/${encontroId}`);
  };

  return (
    <div className="container mx-auto py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/responsavel')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar
          </Button>
          <h1 className="text-3xl font-bold">Encontros dos Meus Filhos</h1>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded">
          <AlertCircle className="w-5 h-5 text-red-600" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      {filhos.length > 0 && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Meus Filhos em Catequese</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filhos.map((filho) => (
                <div
                  key={filho.id}
                  className="p-4 border rounded-lg hover:bg-gray-50"
                >
                  <p className="font-semibold">{filho.nome}</p>
                  {filho.turmaId && (
                    <p className="text-sm text-gray-600">Turma associada</p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="mb-8">
        <EncontroStats stats={stats} isLoading={loading} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Encontros de Catequese</CardTitle>
          <p className="text-sm text-gray-600 mt-2">
            Visualize os encontros das turmas dos seus filhos
          </p>
        </CardHeader>
        <CardContent>
          <EncontroTable
            encontros={encontros}
            onView={handleViewEncontro}
            isLoading={loading || filhosLoading}
            canEdit={false}
            canDelete={false}
          />
        </CardContent>
      </Card>
    </div>
  );
}
