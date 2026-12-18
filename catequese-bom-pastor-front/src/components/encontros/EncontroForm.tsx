import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle } from 'lucide-react';
import { CriarEncontroInput, AtualizarEncontroInput, EncontroCatequetico } from '@/hooks/useEncontros';

interface EncontroFormProps {
  conteudos?: Array<{ id: string; titulo: string }>;
  turmas?: Array<{ id: string; nome: string }>;
  onSubmit: (data: CriarEncontroInput | AtualizarEncontroInput) => Promise<void>;
  onCancel: () => void;
  initialData?: EncontroCatequetico;
  isLoading?: boolean;
  error?: string;
}

export const EncontroForm = ({
  conteudos = [],
  turmas = [],
  onSubmit,
  onCancel,
  initialData,
  isLoading = false,
  error,
}: EncontroFormProps) => {
  const [formData, setFormData] = useState({
    turmaId: initialData?.turmaId || '',
    data: initialData?.data ? new Date(initialData.data).toISOString().slice(0, 16) : '',
    tema: initialData?.tema || '',
    conteudoId: initialData?.conteudoId || '',
    local: initialData?.local || '',
    observacoes: initialData?.observacoes || '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.turmaId || !formData.data || !formData.tema) {
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit(formData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {initialData ? 'Editar Encontro' : 'Novo Encontro'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded">
              <AlertCircle className="w-4 h-4 text-red-600" />
              <span className="text-sm text-red-700">{error}</span>
            </div>
          )}

          <div>
            <Label htmlFor="turmaId">Turma *</Label>
            <Select
              value={formData.turmaId}
              onValueChange={(value) =>
                setFormData({ ...formData, turmaId: value })
              }
              disabled={isSubmitting || isLoading || !!initialData}
            >
              <SelectTrigger id="turmaId">
                <SelectValue placeholder="Selecione uma turma" />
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
            <Label htmlFor="data">Data e Hora *</Label>
            <Input
              id="data"
              type="datetime-local"
              value={formData.data}
              onChange={(e) =>
                setFormData({ ...formData, data: e.target.value })
              }
              disabled={isSubmitting || isLoading}
              required
            />
          </div>

          <div>
            <Label htmlFor="tema">Tema *</Label>
            <Input
              id="tema"
              type="text"
              placeholder="ex: Introdução ao Evangelho"
              value={formData.tema}
              onChange={(e) =>
                setFormData({ ...formData, tema: e.target.value })
              }
              disabled={isSubmitting || isLoading}
              required
            />
          </div>

          <div>
            <Label htmlFor="conteudoId">Conteúdo</Label>
            <Select
              value={formData.conteudoId}
              onValueChange={(value) =>
                setFormData({ ...formData, conteudoId: value })
              }
              disabled={isSubmitting || isLoading}
            >
              <SelectTrigger id="conteudoId">
                <SelectValue placeholder="Selecione um conteúdo" />
              </SelectTrigger>
              <SelectContent>
                {conteudos.map((conteudo) => (
                  <SelectItem key={conteudo.id} value={conteudo.id}>
                    {conteudo.titulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="local">Local</Label>
            <Input
              id="local"
              type="text"
              placeholder="ex: Sala de reuniões"
              value={formData.local}
              onChange={(e) =>
                setFormData({ ...formData, local: e.target.value })
              }
              disabled={isSubmitting || isLoading}
            />
          </div>

          <div>
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              placeholder="Notas adicionais sobre o encontro"
              value={formData.observacoes}
              onChange={(e) =>
                setFormData({ ...formData, observacoes: e.target.value })
              }
              disabled={isSubmitting || isLoading}
              rows={4}
            />
          </div>

          <div className="flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSubmitting || isLoading}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isLoading || !formData.turmaId || !formData.data || !formData.tema}
            >
              {isSubmitting || isLoading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
