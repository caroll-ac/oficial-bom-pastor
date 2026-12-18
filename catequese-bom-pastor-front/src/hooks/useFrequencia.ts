import { useState, useCallback } from 'react';
import { useToast } from './use-toast';

export interface Encontro {
  id: string;
  dataEncontro: string;
  conteudo?: string;
  turmaId: string;
  turmaNome: string;
}

export interface Frequencia {
  id: string;
  catequizandoId: string;
  catequizandoNome: string;
  encontroId: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  dataRegistro: string;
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

  const listarEncontros = useCallback(
    async (turmaId?: string, limit: number = 20, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (turmaId) params.append('turmaId', turmaId);
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetch(`${apiUrl}/encontros?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });

        if (!response.ok) throw new Error('Erro ao listar encontros');

        const data = await response.json();
        setEncontros(data);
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

  const registrarFrequencia = useCallback(
    async (encontroId: string, presencas: Array<{ catequizandoId: string; status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' }>) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`${apiUrl}/registrar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({ encontroId, presencas }),
        });

        if (!response.ok) throw new Error('Erro ao registrar frequência');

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
    async (turmaId: string, limit: number = 20, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetch(`${apiUrl}/turma/${turmaId}?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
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

  const listarFrequenciaCatequizando = useCallback(
    async (catequizandoId: string, turmaId?: string, limit: number = 20, offset: number = 0) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (turmaId) params.append('turmaId', turmaId);
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());

        const response = await fetch(`${apiUrl}/catequizando/${catequizandoId}?${params}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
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
        const response = await fetch(`${apiUrl}/${frequenciaId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({ status, motivo }),
        });

        if (!response.ok) throw new Error('Erro ao atualizar frequência');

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
    listarEncontros,
    registrarFrequencia,
    listarFrequenciaTurma,
    listarFrequenciaCatequizando,
    atualizarFrequencia,
  };
}
