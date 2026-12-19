import { fetchWithAuth } from '@/lib/api';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { FrequenciaForm } from '@/components/frequencia';
import { useFrequencia, type EncontroChamada } from '@/hooks/useFrequencia';
import { AlertCircle, ArrowLeft } from 'lucide-react';

interface Turma {
  id: string;
  nome: string;
  local: string;
}

interface Catequizando {
  id: string;
  nome: string;
  responsavel?: string;
  etapa?: string;
}

type Encontro = EncontroChamada;

export function RegistrarFrequenciaPage() {
  const navigate = useNavigate();
  const { loading, error, encontros, registrarFrequencia, listarEncontros } = useFrequencia();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaId, setTurmaId] = useState<string>('');
  const [catequizandos, setCatequizandos] = useState<Catequizando[]>([]);
  const [encontroSelecionado, setEncontroSelecionado] = useState<Encontro | null>(null);
  const [turmasLoading, setTurmasLoading] = useState(true);

  useEffect(() => {
    carregarTurmas();
  }, []);

  useEffect(() => {
    if (turmaId) {
      carregarEncontros();
      carregarCatequizandos();
    } else {
      setCatequizandos([]);
    }
  }, [turmaId, turmas]);

  const carregarTurmas = async () => {
    try {
      setTurmasLoading(true);
      const response = await fetchWithAuth('/api/area-catequista/turmas');

      if (!response.ok) throw new Error('Erro ao carregar turmas');

      const data = await response.json();
      setTurmas(Array.isArray(data) ? data : (data?.turmas ?? []));
    } catch (err) {
      console.error('Erro ao carregar turmas:', err);
    } finally {
      setTurmasLoading(false);
    }
  };

  const carregarEncontros = async () => {
    if (!turmaId) return;
    try {
      await listarEncontros(turmaId);
    } catch (err) {
      console.error('Erro ao carregar encontros:', err);
    }
  };

  const carregarCatequizandos = () => {
    // A lista de catequizandos já vem junto com cada turma de /api/area-catequista/turmas.
    const turma = turmas.find((item) => String(item.id) === String(turmaId)) as
      | (Turma & { catequizandos?: Catequizando[] })
      | undefined;
    setCatequizandos(turma?.catequizandos ?? []);
  };

  const rotuloChamada = (e: EncontroChamada) =>
    e.chamada.situacao === 'CONCLUIDA'
      ? 'chamada concluída'
      : e.chamada.situacao === 'PARCIAL'
        ? `chamada parcial (${e.chamada.registrados}/${e.chamada.esperados})`
        : 'chamada pendente';

  const handleSubmitFrequencia = async (
    presencas: Array<{ catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' }>,
  ) => {
    if (!encontroSelecionado) throw new Error('Nenhum encontro selecionado');

    await registrarFrequencia(encontroSelecionado.id, presencas);
    setEncontroSelecionado(null);
    // recarrega para refletir a nova situação da chamada (pendente/parcial/concluída)
    await listarEncontros(turmaId);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Registrar Frequência</h1>
          <p className="text-gray-600 text-sm">Marque a presença dos catequizandos</p>
        </div>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6 text-red-800 flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            {error}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Seleção de Turma e Encontro</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium">Turma</label>
            <Select value={turmaId} onValueChange={setTurmaId} disabled={turmasLoading}>
              <SelectTrigger>
                <SelectValue placeholder={turmasLoading ? 'Carregando...' : 'Selecione uma turma'} />
              </SelectTrigger>
              <SelectContent>
                {turmas.map((turma) => (
                  <SelectItem key={turma.id} value={turma.id}>
                    {turma.nome} ({turma.local})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {turmaId && encontros.length > 0 && (
            <div>
              <label className="text-sm font-medium">Encontro</label>
              <Select
                value={encontroSelecionado?.id || ''}
                onValueChange={(id) => {
                  const encontro = encontros.find((e: any) => e.id === id);
                  setEncontroSelecionado(encontro || null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um encontro" />
                </SelectTrigger>
                <SelectContent>
                  {encontros.map((encontro: any) => (
                    <SelectItem key={encontro.id} value={encontro.id}>
                      {new Date(encontro.data).toLocaleDateString('pt-BR')} - {encontro.tema || encontro.conteudo?.titulo || 'Sem tema'} ({rotuloChamada(encontro)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      {encontroSelecionado && catequizandos.length > 0 && (
        <FrequenciaForm
          key={encontroSelecionado.id}
          encontroId={encontroSelecionado.id}
          // presenças já registradas voltam preenchidas; quem está pendente fica sem marcação
          initialPresencas={encontroSelecionado.catequizandos
            .filter((c) => c.presenca !== null)
            .map((c) => ({ catequizandoId: c.id, status: c.presenca as 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' }))}
          catequizandos={catequizandos}
          onSubmit={handleSubmitFrequencia}
          onCancel={() => setEncontroSelecionado(null)}
          loading={loading}
        />
      )}

      {turmaId && encontros.length === 0 && !loading && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardContent className="pt-6 text-yellow-800 flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            Nenhum encontro disponível para esta turma
          </CardContent>
        </Card>
      )}
    </div>
  );
}
