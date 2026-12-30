import { fetchWithAuth } from '@/lib/api';
import { mensagemDeErro } from '@/lib/turmasAdmin';
import { useState } from 'react';
import type { ChamadaInfo } from '@/components/frequencia/ConfiabilidadeChamada';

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
    motivo?: string | null;
  }>;
  totalParticipantes?: number;
  /** Encontro cancelado: o histórico de frequência é preservado, mas ele não pode mais ser editado. */
  cancelado?: boolean;
  /** Só no detalhe de encontro cancelado: motivo informado e observações de antes do cancelamento. */
  motivoCancelamento?: string | null;
  observacoesOriginais?: string | null;
  chamada?: ChamadaInfo;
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível listar os encontros'));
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível carregar o encontro'));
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível criar o encontro'));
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível salvar o encontro'));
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível cancelar o encontro'));
      }

      const data = await response.json();
      setEncontros(encontros.map((e) => (e.id === id ? { ...e, cancelado: true } : e)));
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
        throw new Error(await mensagemDeErro(response, 'Não foi possível carregar as estatísticas'));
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
