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
  turmas?: Array<{ id: string; nome: string; local?: string | null }>;
  onSubmit: (data: CriarEncontroInput | AtualizarEncontroInput) => Promise<void>;
  onCancel: () => void;
  initialData?: EncontroCatequetico;
  isLoading?: boolean;
  error?: string;
  /** Edição com a chamada já registrada: data e conteúdo ficam fixos para todos os perfis (o histórico de frequência depende deles). */
  bloquearDataEConteudo?: boolean;
}

/** Valor de <input type="datetime-local"> no horário local (toISOString() devolveria UTC e deslocaria a hora). */
const paraCampoDataHora = (valor: string) => {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(data.getHours())}:${pad(data.getMinutes())}`;
};

export const EncontroForm = ({
  conteudos = [],
  turmas = [],
  onSubmit,
  onCancel,
  initialData,
  isLoading = false,
  error,
  bloquearDataEConteudo = false,
}: EncontroFormProps) => {
  const [formData, setFormData] = useState({
    turmaId: initialData?.turmaId || '',
    data: initialData?.data ? paraCampoDataHora(initialData.data) : '',
    tema: initialData?.tema || '',
    conteudoId: initialData?.conteudoId || '',
    observacoes: initialData?.observacoes || '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const turmaSelecionada = turmas.find((turma) => turma.id === formData.turmaId);
  // O conteúdo atual do encontro sempre aparece na lista, mesmo que já não esteja entre os liberados ao usuário.
  const opcoesConteudo =
    initialData?.conteudo && !conteudos.some((conteudo) => conteudo.id === initialData.conteudo?.id)
      ? [{ id: initialData.conteudo.id, titulo: initialData.conteudo.titulo }, ...conteudos]
      : conteudos;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.turmaId || !formData.data || !formData.tema || (!initialData && !formData.conteudoId)) {
      return;
    }

    // Envia somente os campos aceitos pela API. O local do encontro é o da turma (não é enviado).
    const dataIso = new Date(formData.data).toISOString();
    const observacoes = formData.observacoes.trim() || undefined;
    // Na edição só vão os campos alterados; observações vazias limpam o texto (string vazia), não são ignoradas.
    const dataMudou = !!initialData && formData.data !== paraCampoDataHora(initialData.data);
    const conteudoMudou = !!initialData && !!formData.conteudoId && formData.conteudoId !== initialData.conteudoId;
    const payload: CriarEncontroInput | AtualizarEncontroInput = initialData
      ? {
          data: dataMudou ? dataIso : undefined,
          tema: formData.tema.trim(),
          conteudoId: conteudoMudou ? formData.conteudoId : undefined,
          observacoes: formData.observacoes.trim(),
        }
      : { turmaId: formData.turmaId, data: dataIso, tema: formData.tema.trim(), conteudoId: formData.conteudoId, observacoes };

    try {
      setIsSubmitting(true);
      await onSubmit(payload);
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
            {turmaSelecionada && (
              <p className="mt-1 text-sm text-muted-foreground">
                Local: {turmaSelecionada.local || 'não informado na turma'} (definido no cadastro da turma)
              </p>
            )}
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
              disabled={isSubmitting || isLoading || bloquearDataEConteudo}
              required
            />
            {bloquearDataEConteudo && (
              <p className="mt-1 text-sm text-muted-foreground">
                A chamada deste encontro já foi registrada: a data e o conteúdo não podem mais ser alterados. Tema e observações continuam editáveis.
              </p>
            )}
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
            <Label htmlFor="conteudoId">Conteúdo *</Label>
            <Select
              value={formData.conteudoId}
              onValueChange={(value) =>
                setFormData({ ...formData, conteudoId: value })
              }
              disabled={isSubmitting || isLoading || bloquearDataEConteudo}
            >
              <SelectTrigger id="conteudoId">
                <SelectValue placeholder="Selecione um conteúdo" />
              </SelectTrigger>
              <SelectContent>
                {opcoesConteudo.map((conteudo) => (
                  <SelectItem key={conteudo.id} value={conteudo.id}>
                    {conteudo.titulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {opcoesConteudo.length === 0 && (
              <p className="mt-1 text-sm text-destructive">
                Nenhum conteúdo disponível. Catequistas só usam conteúdos liberados pela coordenação.
              </p>
            )}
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
              disabled={isSubmitting || isLoading || !formData.turmaId || !formData.data || !formData.tema || (!initialData && !formData.conteudoId)}
            >
              {isSubmitting || isLoading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
};
