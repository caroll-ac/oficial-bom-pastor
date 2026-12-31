import { Badge } from "@/components/ui/badge";

export type ConfiabilidadeChamada = "CONFIRMADA" | "LEGADA" | "NECESSITA_REVISAO";
export type MotivoConfiabilidade = "ANTERIOR_AO_MARCO" | "REGISTROS_FORA_DO_VINCULO" | "VINCULO_LEGADO_SEM_INICIO" | "MARCO_AUSENTE";

/** Situação da chamada devolvida pela API; a confiabilidade diz se a composição da turma na data é conhecida. */
export interface ChamadaInfo {
  situacao: "PENDENTE" | "PARCIAL" | "CONCLUIDA";
  registrados: number;
  esperados: number;
  confiabilidade?: ConfiabilidadeChamada;
  motivos?: MotivoConfiabilidade[];
  foraDoVinculo?: number;
  semParticipantes?: boolean;
}

const MOTIVOS: Record<MotivoConfiabilidade, string> = {
  ANTERIOR_AO_MARCO:
    "Encontro anterior ao início do histórico de vínculos: a turma da época é estimada pelos vínculos legados, sem data de início conhecida.",
  REGISTROS_FORA_DO_VINCULO:
    "Há frequência registrada de quem não estava vinculado à turma na data do encontro. Esses registros foram mantidos, mas não contam como esperados.",
  VINCULO_LEGADO_SEM_INICIO:
    "A composição depende de vínculo legado com início desconhecido: a turma da data é estimada, não comprovada.",
  MARCO_AUSENTE: "O marco do histórico de vínculos não está gravado: não é possível confirmar a composição da turma.",
};

/** Selo discreto: só aparece quando a chamada NÃO está confirmada. */
export function ConfiabilidadeBadge({ chamada }: { chamada?: ChamadaInfo | null }) {
  if (!chamada?.confiabilidade || chamada.confiabilidade === "CONFIRMADA") return null;
  return chamada.confiabilidade === "LEGADA" ? (
    <Badge variant="secondary" title={MOTIVOS.VINCULO_LEGADO_SEM_INICIO}>Histórico legado</Badge>
  ) : (
    <Badge variant="destructive" title="Frequência com informações incompletas ou inconsistentes">Necessita revisão</Badge>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function sufixoConfiabilidade(chamada?: ChamadaInfo | null) {
  if (chamada?.confiabilidade === "LEGADA") return " · histórico legado";
  if (chamada?.confiabilidade === "NECESSITA_REVISAO") return " · necessita revisão";
  return "";
}

/** Aviso explicativo para telas de detalhe. */
export function AvisoConfiabilidade({ chamada }: { chamada?: ChamadaInfo | null }) {
  if (!chamada?.confiabilidade || chamada.confiabilidade === "CONFIRMADA") return null;
  const motivos = (chamada.motivos ?? []).map((m) => MOTIVOS[m]);
  const ruim = chamada.confiabilidade === "NECESSITA_REVISAO";
  return (
    <div
      role="status"
      className={`rounded-lg border p-3 text-sm ${ruim ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-amber-300 bg-amber-50 text-amber-900"}`}
    >
      <p className="font-semibold">{ruim ? "Chamada necessita revisão" : "Chamada de histórico legado"}</p>
      {motivos.map((m) => (
        <p key={m} className="mt-1 text-xs">{m}</p>
      ))}
      {!!chamada.foraDoVinculo && <p className="mt-1 text-xs">Registros fora do vínculo: {chamada.foraDoVinculo}.</p>}
    </div>
  );
}
