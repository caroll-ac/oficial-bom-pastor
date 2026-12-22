import { fetchWithAuth } from '@/lib/api';
import { useState } from 'react';

export interface EncontroCatequetico {
  id: string;
  turmaId: string;
  conteudoId: string;
  data: string;
  tema: string;
  local?: string;
  observacoes?: string;
  turma?: {
    id: string;
    /** Local cadastrado na turma: é a referência de local do encontro */
    local?: string | null;
    nome: string;
    etapa?: {
      id: string;
      nome: string;
    };
  };
  conteudo?: {
    id: string;
    titulo: string;
  };
  frequencias?: Array<{
    id: string;
    catequizandoId: string;
    nomeCatequizando?: string;
    status: string;
  }>;
  totalParticipantes?: number;
}

export interface EncontroStats {
  totalEncontros: number;
  encontrosMes: number;
  participacaoMedia: number;
}

export interface CriarEncontroInput {
  turmaId: string;
  data: string;
  tema: string;
  conteudoId: string;
  observacoes?: string;
}

export interface AtualizarEncontroInput {
  data?: string;
  tema?: string;
  conteudoId?: string;
  observacoes?: string;
}

export interface CancelarEncontroInput {
  motivo: string;
}

export const useEncontros = () => {
  const [encontros, setEncontros] = useState<EncontroCatequetico[]>([]);
  const [encontroAtual, setEncontroAtual] = useState<EncontroCatequetico | null>(null);
  const [stats, setStats] = useState<EncontroStats>({
    totalEncontros: 0,
    encontrosMes: 0,
    participacaoMedia: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getHeaders = () => ({
    'Content-Type': 'application/json',
  });

  const listarEncontros = async (turmaId?: string, limit: number = 20, offset: number = 0) => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (turmaId) params.append('turmaId', turmaId);
      params.append('limit', limit.toString());
      params.append('offset', offset.toString());

      const response = await fetchWithAuth(`/api/encontros?${params.toString()}`, {
        headers: getHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status}`);
      }

      const data = await response.json();
      setEncontros(data.encontros || []);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao listar encontros';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const obterEncontro = async (id: string) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetchWithAuth(`/api/encontros/${id}`, {
        headers: getHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status}`);
      }

      const data = await response.json();
      setEncontroAtual(data);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao obter encontro';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const criarEncontro = async (dto: CriarEncontroInput) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetchWithAuth('/api/encontros', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(dto),
      });

      if (!response.ok) {
        // Mostra o motivo devolvido pela API (ex.: conteúdo não liberado) em vez de só o código HTTP
        const corpo = await response.json().catch(() => null);
        const detalhe = Array.isArray(corpo?.message) ? corpo.message.join(' ') : corpo?.message;
        throw new Error(typeof detalhe === 'string' ? detalhe : `Erro: ${response.status}`);
      }

      const data = await response.json();
      setEncontros([data, ...encontros]);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao criar encontro';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const atualizarEncontro = async (id: string, dto: AtualizarEncontroInput) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetchWithAuth(`/api/encontros/${id}`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(dto),
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status}`);
      }

      const data = await response.json();
      setEncontros(encontros.map((e) => (e.id === id ? data : e)));
      setEncontroAtual(data);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar encontro';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const cancelarEncontro = async (id: string, dto: CancelarEncontroInput) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetchWithAuth(`/api/encontros/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
        body: JSON.stringify(dto),
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status}`);
      }

      const data = await response.json();
      setEncontros(encontros.filter((e) => e.id !== id));
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao cancelar encontro';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const obterEstatisticas = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetchWithAuth('/api/encontros/estatisticas', {
        headers: getHeaders(),
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status}`);
      }

      const data = await response.json();
      setStats(data);
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao obter estatísticas';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    encontros,
    encontroAtual,
    stats,
    loading,
    error,
    listarEncontros,
    obterEncontro,
    criarEncontro,
    atualizarEncontro,
    cancelarEncontro,
    obterEstatisticas,
  };
};
