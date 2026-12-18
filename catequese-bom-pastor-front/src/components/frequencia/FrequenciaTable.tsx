import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

export interface FrequenciaRecord {
  id: string;
  catequizandoId: string;
  catequizandoNome: string;
  encontroId: string;
  status: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  dataRegistro: string;
  justificativa?: string;
  observacao?: string;
}

interface FrequenciaTableProps {
  frequencias: FrequenciaRecord[];
  loading?: boolean;
  onEdit?: (frequencia: FrequenciaRecord) => void;
  sortBy?: 'catequizando' | 'data' | 'status';
  filterStatus?: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO' | 'TODOS';
}

export function FrequenciaTable({
  frequencias,
  loading = false,
  onEdit,
  sortBy = 'data',
  filterStatus = 'TODOS',
}: FrequenciaTableProps) {
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentSort, setCurrentSort] = useState(sortBy);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PRESENTE':
        return 'bg-green-50 text-green-700';
      case 'AUSENTE':
        return 'bg-red-50 text-red-700';
      case 'JUSTIFICADO':
        return 'bg-yellow-50 text-yellow-700';
      default:
        return 'bg-gray-50 text-gray-700';
    }
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      PRESENTE: '✓ Presente',
      AUSENTE: '✗ Ausente',
      JUSTIFICADO: '~ Justificado',
    };
    return labels[status] || status;
  };

  let filteredFrequencias = frequencias;
  if (filterStatus !== 'TODOS') {
    filteredFrequencias = frequencias.filter((f) => f.status === filterStatus);
  }

  let sortedFrequencias = [...filteredFrequencias];
  sortedFrequencias.sort((a, b) => {
    let aValue: any;
    let bValue: any;

    switch (currentSort) {
      case 'catequizando':
        aValue = a.catequizandoNome;
        bValue = b.catequizandoNome;
        break;
      case 'status':
        aValue = a.status;
        bValue = b.status;
        break;
      case 'data':
      default:
        aValue = new Date(a.dataRegistro).getTime();
        bValue = new Date(b.dataRegistro).getTime();
    }

    if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
    return 0;
  });

  const handleSort = (column: 'catequizando' | 'data' | 'status') => {
    if (currentSort === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setCurrentSort(column);
      setSortOrder('asc');
    }
  };

  const SortIcon = ({ column }: { column: string }) => {
    if (currentSort !== column) return <ChevronDown className="h-4 w-4 opacity-30" />;
    return sortOrder === 'asc' ? (
      <ChevronUp className="h-4 w-4" />
    ) : (
      <ChevronDown className="h-4 w-4" />
    );
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-gray-500">
          Carregando frequências...
        </CardContent>
      </Card>
    );
  }

  if (sortedFrequencias.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 text-center text-gray-500">
          Nenhuma frequência registrada
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Frequências</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-2 text-left">
                  <button
                    onClick={() => handleSort('catequizando')}
                    className="flex items-center gap-1 font-medium hover:text-blue-600"
                  >
                    Catequizando
                    <SortIcon column="catequizando" />
                  </button>
                </th>
                <th className="px-4 py-2 text-center">
                  <button
                    onClick={() => handleSort('status')}
                    className="flex items-center justify-center gap-1 font-medium hover:text-blue-600 w-full"
                  >
                    Status
                    <SortIcon column="status" />
                  </button>
                </th>
                <th className="px-4 py-2 text-center">
                  <button
                    onClick={() => handleSort('data')}
                    className="flex items-center justify-center gap-1 font-medium hover:text-blue-600 w-full"
                  >
                    Data
                    <SortIcon column="data" />
                  </button>
                </th>
                <th className="px-4 py-2 text-left font-medium">Observação</th>
                {onEdit && <th className="px-4 py-2 text-center font-medium">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {sortedFrequencias.map((freq) => (
                <tr key={freq.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 font-medium">{freq.catequizandoNome}</td>
                  <td className="px-4 py-2 text-center">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(freq.status)}`}>
                      {getStatusLabel(freq.status)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-center text-xs text-gray-600">
                    {new Date(freq.dataRegistro).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-600">
                    {freq.justificativa || freq.observacao || '—'}
                  </td>
                  {onEdit && (
                    <td className="px-4 py-2 text-center">
                      <Button size="sm" variant="ghost" onClick={() => onEdit(freq)}>
                        Editar
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
