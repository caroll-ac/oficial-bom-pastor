import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EncontroCatequetico } from '@/hooks/useEncontros';
import { Edit2, Trash2, Eye } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface EncontroTableProps {
  encontros: EncontroCatequetico[];
  onEdit?: (encontroId: string) => void;
  onDelete?: (encontroId: string) => void;
  onView?: (encontroId: string) => void;
  isLoading?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export const EncontroTable = ({
  encontros,
  onEdit,
  onDelete,
  onView,
  isLoading = false,
  canEdit = true,
  canDelete = true,
}: EncontroTableProps) => {
  if (isLoading) {
    return (
      <div className="flex justify-center items-center p-8">
        <p className="text-gray-500">Carregando encontros...</p>
      </div>
    );
  }

  if (!encontros || encontros.length === 0) {
    return (
      <div className="flex justify-center items-center p-8">
        <p className="text-gray-500">Nenhum encontro registrado</p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Data</TableHead>
            <TableHead>Tema</TableHead>
            <TableHead>Turma</TableHead>
            <TableHead>Participantes</TableHead>
            <TableHead>Local</TableHead>
            <TableHead>Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {encontros.map((encontro) => (
            <TableRow key={encontro.id}>
              <TableCell className="font-mono text-sm">
                {format(new Date(encontro.data), 'dd/MM/yyyy HH:mm', {
                  locale: ptBR,
                })}
              </TableCell>
              <TableCell className="font-semibold">
                {encontro.tema}
                {encontro.cancelado && (
                  <Badge variant="destructive" className="ml-2 align-middle">
                    Cancelado
                  </Badge>
                )}
              </TableCell>
              <TableCell>{encontro.turma?.nome || '-'}</TableCell>
              <TableCell className="text-center">
                {encontro.totalParticipantes || 0}
              </TableCell>
              <TableCell>{encontro.turma?.local || encontro.local || '-'}</TableCell>
              <TableCell>
                <div className="flex gap-2">
                  {onView && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onView(encontro.id)}
                      title="Visualizar"
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  )}
                  {onEdit && canEdit && !encontro.cancelado && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onEdit(encontro.id)}
                      title="Editar"
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                  )}
                  {onDelete && canDelete && !encontro.cancelado && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete(encontro.id)}
                      title="Cancelar encontro"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
