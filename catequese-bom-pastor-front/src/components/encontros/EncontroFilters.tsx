import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Search, X } from 'lucide-react';
import { useState } from 'react';

interface EncontroFiltersProps {
  onFilterChange: (filters: {
    turmaId?: string;
    tema?: string;
    local?: string;
  }) => void;
  turmas?: Array<{ id: string; nome: string }>;
  isLoading?: boolean;
}

export const EncontroFilters = ({
  onFilterChange,
  turmas = [],
  isLoading = false,
}: EncontroFiltersProps) => {
  const [turmaId, setTurmaId] = useState<string>('');
  const [tema, setTema] = useState<string>('');
  const [local, setLocal] = useState<string>('');

  const handleFilter = () => {
    onFilterChange({
      turmaId: turmaId || undefined,
      tema: tema || undefined,
      local: local || undefined,
    });
  };

  const handleClear = () => {
    setTurmaId('');
    setTema('');
    setLocal('');
    onFilterChange({});
  };

  return (
    <div className="bg-gray-50 p-4 rounded-lg border">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <Label htmlFor="filter-turma">Turma</Label>
          <Select
            value={turmaId}
            onValueChange={setTurmaId}
            disabled={isLoading}
          >
            <SelectTrigger id="filter-turma">
              <SelectValue placeholder="Todas as turmas" />
            </SelectTrigger>
            <SelectContent>
              {turmas.map((turma) => (
                <SelectItem key={turma.id} value={turma.id}>
                  {turma.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="filter-tema">Tema</Label>
          <Input
            id="filter-tema"
            type="text"
            placeholder="Buscar tema"
            value={tema}
            onChange={(e) => setTema(e.target.value)}
            disabled={isLoading}
          />
        </div>

        <div>
          <Label htmlFor="filter-local">Local</Label>
          <Input
            id="filter-local"
            type="text"
            placeholder="Buscar local"
            value={local}
            onChange={(e) => setLocal(e.target.value)}
            disabled={isLoading}
          />
        </div>

        <div className="flex items-end gap-2">
          <Button
            onClick={handleFilter}
            disabled={isLoading}
            className="flex-1"
            size="sm"
          >
            <Search className="w-4 h-4 mr-2" />
            Filtrar
          </Button>
          <Button
            onClick={handleClear}
            variant="outline"
            disabled={isLoading || (!turmaId && !tema && !local)}
            size="sm"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
