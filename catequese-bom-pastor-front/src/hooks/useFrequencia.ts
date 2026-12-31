import { fetchWithAuth } from '@/lib/api';
import { useState, useCallback } from 'react';
import type { ChamadaInfo } from '@/components/frequencia/ConfiabilidadeChamada';
import { useToast } from './use-toast';

export interface EncontroChamada {
  id: string;
  turmaId: string;
  data: string;
  tema?: string | null;
  observacoes?: string | null;
  conteudo?: { id: string; titulo: string } | null;
  cancelado?: boolean;
  chamada: ChamadaInfo;
  // presenca null = ainda sem registro (pendente); AUSENTE só aparece quando a falta foi registrada
  catequizandos: Array<{ id: string; nome: string; presenca: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' | null; motivo?: string | null }>;
  // frequência registrada de quem não era da turma na data (preservada, somente leitura)
  registrosForaDoVinculo?: Array<{ id: string; nome: string; presenca: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' }>;
}

export type Encontro = EncontroChamada;

export interface EstatisticasTurma {
  turma: { id: string; nome: string; totalCatequizandos: number };
  totalEncontros: number;
  encontrosCancelados: number;
  chamadas: { pendentes: number; parciais: number; concluidas: number };
  confiabilidade?: { confirmadas: number; legadas: number; necessitamRevisao: number };
  totalRegistros: number;
  presentes: number;
  ausentes: number;
  justificados: number;
  percentualPresenca: number;
  percentualFaltas: number;
  percentualJustificados: number;
  porCatequizando: Array<{
    catequizandoId: string;
    nome: string;
    presentes: number;
    ausentes: number;
    justificados: number;
    total: number;
    percentualPresenca: number;
  }>;
}

async function mensagemDoServidor(response: Response, padrao: string) {
  try {
    const corpo = await response.json();
    const mensagem = Array.isArray(corpo?.message) ? corpo.message.join(' ') : corpo?.message;
    return typeof mensagem === 'string' && mensagem ? mensagem : padrao;
  } catch {
    return padrao;
  }
}

export interface Frequencia {
  id: string;
  catequizandoId: string;
  catequizandoNome: string;
  encontroId: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  dataRegistro: string | null;
  encontroData?: string;
  tema?: string | null;
  justificativa?: string;
}

interface UseFrequenciaOptions {
  apiUrl?: string;
}

export function useFrequencia(options: UseFrequenciaOptions = {}) {
  const { toast } = useToast();
  const apiUrl = options.apiUrl || '/api/frequencia';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [encontros, setEncontros] = useState<Encontro[]>([]);
  const [frequencias, setFrequencias] = useState<Frequencia[]>([]);
  const [estatisticas, setEstatisticas] = useState<EstatisticasTurma | null>(null);

  const listarEncontros = useCallback(
    async (turmaId?: string, limit: number = 20, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (turmaId) params.append('turmaId', turmaId);
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetchWithAuth(`${apiUrl}/encontros?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) throw new Error(await mensagemDoServidor(response, 'Erro ao listar encontros'));

        const data = await response.json();
        // a API devolve { total, encontros }; encontros cancelados não aceitam chamada
        const lista: EncontroChamada[] = (Array.isArray(data) ? data : (data?.encontros ?? [])).filter(
          (e: EncontroChamada) => !e.cancelado,
        );
        setEncontros(lista);
        return lista;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        return [];
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, toast],
  );

  const registrarFrequencia = useCallback(
    async (encontroId: string, presencas: Array<{ catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO'; motivo?: string }>) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetchWithAuth(`${apiUrl}/registrar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ encontroId, presencas }),
        });

        if (!response.ok) throw new Error(await mensagemDoServidor(response, 'Erro ao registrar frequência'));

        const data = await response.json();
        toast({ title: 'Sucesso', description: 'Frequência registrada com sucesso' });
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, toast],
  );

  const listarFrequenciaTurma = useCallback(
    async (turmaId: string, limit: number = 100, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetchWithAuth(`${apiUrl}/turma/${turmaId}/registros?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) throw new Error(await mensagemDoServidor(response, 'Erro ao listar frequências'));

        const data = await response.json();
        const lista: Frequencia[] = data?.frequencias ?? [];
        setFrequencias(lista);
        return lista;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        return [];
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, toast],
  );

  const carregarEstatisticasTurma = useCallback(
    async (turmaId: string) => {
      setError(null);
      try {
        const response = await fetchWithAuth(`${apiUrl}/turma/${turmaId}/estatisticas`, { method: 'GET' });
        if (!response.ok) throw new Error(await mensagemDoServidor(response, 'Erro ao carregar estatísticas'));
        const data: EstatisticasTurma = await response.json();
        setEstatisticas(data);
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        setEstatisticas(null);
        return null;
      }
    },
    [apiUrl, toast],
  );

  const listarFrequenciaCatequizando = useCallback(
    async (catequizandoId: string, turmaId?: string, limit: number = 20, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (turmaId) params.append('turmaId', turmaId);
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetchWithAuth(`${apiUrl}/catequizando/${catequizandoId}?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) throw new Error('Erro ao listar frequências');

        const data = await response.json();
        setFrequencias(data);
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        return [];
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, toast],
  );

  const atualizarFrequencia = useCallback(
    async (frequenciaId: string, status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO', motivo?: string) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetchWithAuth(`${apiUrl}/${frequenciaId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status, motivo }),
        });

        if (!response.ok) throw new Error(await mensagemDoServidor(response, 'Erro ao atualizar frequência'));

        const data = await response.json();
        toast({ title: 'Sucesso', description: 'Frequência atualizada com sucesso' });
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido';
        setError(message);
        toast({ title: 'Erro', description: message, variant: 'destructive' });
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, toast],
  );

  return {
    loading,
    error,
    encontros,
    frequencias,
    estatisticas,
    carregarEstatisticasTurma,
    listarEncontros,
    registrarFrequencia,
    listarFrequenciaTurma,
    listarFrequenciaCatequizando,
    atualizarFrequencia,
  };
}
