import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';
import { useState } from 'react';

export interface FrequenciaFiltersState {
  status?: 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
  turmaId?: string;
  dataInicio?: string;
  dataFim?: string;
  catequizandoNome?: string;
}

interface Turma {
  id: string;
  nome: string;
}

interface FrequenciaFiltersProps {
  turmas?: Turma[];
  onFilterChange: (filters: FrequenciaFiltersState) => void;
  loading?: boolean;
  showTurmaFilter?: boolean;
  showStatusFilter?: boolean;
  showDateFilter?: boolean;
  showCatequizandoFilter?: boolean;
}

export function FrequenciaFilters({
  turmas = [],
  onFilterChange,
  loading = false,
  showTurmaFilter = true,
  showStatusFilter = true,
  showDateFilter = true,
  showCatequizandoFilter = false,
}: FrequenciaFiltersProps) {
  const [filters, setFilters] = useState<FrequenciaFiltersState>({});
  const [searchText, setSearchText] = useState('');

  const handleFilterChange = (key: keyof FrequenciaFiltersState, value: any) => {
    const novosFiltros = { ...filters, [key]: value || undefined };
    setFilters(novosFiltros);
  };

  const handleSearch = () => {
    const novosFiltros = {
      ...filters,
      catequizandoNome: searchText || undefined,
    };
    setFilters(novosFiltros);
    onFilterChange(novosFiltros);
  };

  const handleApplyFilters = () => {
    onFilterChange(filters);
  };

  const handleClearFilters = () => {
    setFilters({});
    setSearchText('');
    onFilterChange({});
  };

  const hasActiveFilters = Object.values(filters).some((v) => v !== undefined && v !== '') || searchText;

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {showTurmaFilter && (
              <div className="space-y-2">
                <Label htmlFor="turma">Turma</Label>
                <Select
                  value={filters.turmaId || ''}
                  onValueChange={(value) => handleFilterChange('turmaId', value)}
                >
                  <SelectTrigger id="turma">
                    <SelectValue placeholder="Todas as turmas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Todas as turmas</SelectItem>
                    {turmas.map((turma) => (
                      <SelectItem key={turma.id} value={turma.id}>
                        {turma.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {showStatusFilter && (
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={filters.status || ''}
                  onValueChange={(value) => handleFilterChange('status', value)}
                >
                  <SelectTrigger id="status">
                    <SelectValue placeholder="Todos os status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Todos os status</SelectItem>
                    <SelectItem value="PRESENTE">Presente</SelectItem>
                    <SelectItem value="AUSENTE">Ausente</SelectItem>
                    <SelectItem value="JUSTIFICADO">Justificado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {showDateFilter && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="dataInicio">Data Início</Label>
                  <input
                    id="dataInicio"
                    type="date"
                    value={filters.dataInicio || ''}
                    onChange={(e) => handleFilterChange('dataInicio', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="dataFim">Data Fim</Label>
                  <input
                    id="dataFim"
                    type="date"
                    value={filters.dataFim || ''}
                    onChange={(e) => handleFilterChange('dataFim', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </>
            )}
          </div>

          {showCatequizandoFilter && (
            <div className="space-y-2">
              <Label htmlFor="search">Buscar Catequizando</Label>
              <div className="flex gap-2">
                <input
                  id="search"
                  type="text"
                  placeholder="Nome do catequizando..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <Button size="sm" onClick={handleSearch} disabled={loading}>
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          <div className="flex gap-2 justify-end">
            {hasActiveFilters && (
              <Button variant="outline" onClick={handleClearFilters} disabled={loading}>
                Limpar Filtros
              </Button>
            )}
            <Button onClick={handleApplyFilters} disabled={loading}>
              {loading ? 'Filtrando...' : 'Aplicar Filtros'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
