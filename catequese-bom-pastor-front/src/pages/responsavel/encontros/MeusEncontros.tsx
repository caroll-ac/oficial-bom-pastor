import { fetchWithAuth } from '@/lib/api';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EncontroTable, EncontroStats } from '@/components/encontros';
import { useEncontros } from '@/hooks/useEncontros';
import { ArrowLeft } from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/layout/PageStates';
import { PARENT_NAV_ITEMS } from '@/lib/sidebarNavItems';

export function ResponsavelEncontrosPage() {
  const navigate = useNavigate();
  const { loading, error, encontros, stats, listarEncontros, obterEstatisticas } = useEncontros();

  const [filhos, setFilhos] = useState<Array<{ id: string; nome: string; turmaId?: string | null; turma?: { nome: string } | null }>>([]);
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
      // Endpoint real do projeto (ResponsaveisController): devolve { data: [...] } só com os filhos do usuário logado
      const response = await fetchWithAuth('/api/responsaveis/filhos/meus-filhos');

      if (!response.ok) return;

      const data = await response.json();
      setFilhos(Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Erro ao carregar filhos:', err);
    }
  };

  const handleViewEncontro = (encontroId: string) => {
    navigate(`/pais/encontros/${encontroId}`);
  };

  return (
    <DashboardShell items={PARENT_NAV_ITEMS} title="Encontros dos meus filhos" description="Visualize os encontros das turmas dos seus filhos.">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/pais')}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar ao painel
        </Button>
      </div>

      {error && <ErrorState message={error} />}

      {filhos.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Meus Filhos em Catequese</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filhos.map((filho) => (
                <div
                  key={filho.id}
                  className="rounded-lg border p-4 hover:bg-muted/50"
                >
                  <p className="font-semibold">{filho.nome}</p>
                  <p className="text-sm text-muted-foreground">
                    {filho.turma?.nome ? `Turma: ${filho.turma.nome}` : 'Ainda não alocado em turma'}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <EncontroStats stats={stats} isLoading={loading} />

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
    </DashboardShell>
  );
}
