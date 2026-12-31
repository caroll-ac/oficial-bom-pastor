import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/layout/PageStates";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dataBr, type EncontroTurma, type Movimentacao } from "./tipos";

type Status = "PRESENTE" | "AUSENTE" | "JUSTIFICADO";
type Celula = { tipo: "registro"; status: Status; fora?: boolean; motivo?: string | null } | { tipo: "pendente" } | { tipo: "ausenteDaTurma" };
type Linha = { id: string; nome: string; avisos: string[]; celulas: Celula[]; presencas: number; faltas: number; justificadas: number; percentual: number | null };

const VISIVEIS = 12;
const CLASSES: Record<Status, string> = {
  PRESENTE: "bg-emerald-100 text-emerald-800",
  AUSENTE: "bg-red-100 text-red-800 font-bold",
  JUSTIFICADO: "bg-amber-100 text-amber-800",
};
const LETRA: Record<Status, string> = { PRESENTE: "P", AUSENTE: "F", JUSTIFICADO: "J" };
const NOME: Record<Status, string> = { PRESENTE: "Presente", AUSENTE: "Falta", JUSTIFICADO: "Falta justificada" };

/**
 * Mapa de frequência da turma: uma linha por catequizando e uma coluna por encontro realizado, para achar as
 * faltas de relance. Usa a composição da turma NA DATA de cada encontro (quem não era da turma fica em branco).
 */
export function MapaFrequencia({ encontros, alunosAtuais = [], movimentacoes = [] }: { encontros: EncontroTurma[]; alunosAtuais?: { id: string; nome: string }[]; movimentacoes?: Movimentacao[] }) {
  const [todos, setTodos] = useState(false);
  const [soComFaltas, setSoComFaltas] = useState(false);
  const [maisFaltasPrimeiro, setMaisFaltasPrimeiro] = useState(false);

  const { colunas, linhas, totalColunas } = useMemo(() => {
    const agora = Date.now();
    const realizados = encontros
      .filter((e) => !e.cancelado && new Date(e.data).getTime() <= agora)
      .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime());
    const recorte = todos ? realizados : realizados.slice(-VISIVEIS);

    const nomes = new Map<string, string>();
    for (const e of recorte) {
      e.catequizandos?.forEach((c) => nomes.set(c.id, c.nome));
      e.registrosForaDoVinculo?.forEach((c) => nomes.set(c.id, c.nome));
    }
    // Quem é da turma hoje também ganha linha, mesmo que ainda não estivesse nos encontros exibidos (célula cinza).
    for (const a of alunosAtuais) if (!nomes.has(a.id)) nomes.set(a.id, a.nome);
    const primeira = recorte.length ? new Date(recorte[0].data).getTime() : 0;
    const avisosDe = (id: string) => {
      const avisos: string[] = [];
      for (const m of movimentacoes.filter((x) => x.catequizandoId === id)) {
        if (m.entrouEm && new Date(m.entrouEm).getTime() > primeira) avisos.push(`Entrou em ${dataBr(m.entrouEm)}`);
        if (m.saiuEm) avisos.push(`${m.saida === "DESVINCULO" ? "Desvinculado" : m.saida ? "Transferido" : "Saiu da turma"} em ${dataBr(m.saiuEm)}`);
      }
      return avisos;
    };
    const porEncontro = recorte.map((e) => {
      const mapa = new Map<string, Celula>();
      e.catequizandos?.forEach((c) => mapa.set(c.id, c.presenca ? { tipo: "registro", status: c.presenca, motivo: c.motivo } : { tipo: "pendente" }));
      e.registrosForaDoVinculo?.forEach((c) => mapa.set(c.id, { tipo: "registro", status: c.presenca, fora: true, motivo: c.motivo }));
      return mapa;
    });

    const itens: Linha[] = [...nomes].map(([id, nome]) => {
      const celulas = porEncontro.map((m) => m.get(id) ?? ({ tipo: "ausenteDaTurma" } as Celula));
      const contar = (s: Status) => celulas.filter((c) => c.tipo === "registro" && c.status === s).length;
      const presencas = contar("PRESENTE");
      const faltas = contar("AUSENTE");
      const justificadas = contar("JUSTIFICADO");
      const total = presencas + faltas + justificadas;
      return { id, nome, avisos: avisosDe(id), celulas, presencas, faltas, justificadas, percentual: total > 0 ? Math.round((presencas / total) * 100) : null };
    });
    return { colunas: recorte, linhas: itens, totalColunas: realizados.length };
  }, [encontros, alunosAtuais, movimentacoes, todos]);

  const exibidas = useMemo(() => {
    let lista = soComFaltas ? linhas.filter((l) => l.faltas > 0) : [...linhas];
    lista = lista.sort((a, b) => (maisFaltasPrimeiro ? b.faltas - a.faltas : 0) || a.nome.localeCompare(b.nome, "pt-BR"));
    return lista;
  }, [linhas, soComFaltas, maisFaltasPrimeiro]);

  return (
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle className="text-lg">Mapa de frequência</CardTitle>
        <CardDescription>Cada linha é um catequizando e cada coluna um encontro realizado. Encontros cancelados não aparecem.</CardDescription>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={soComFaltas ? "default" : "outline"} aria-pressed={soComFaltas} onClick={() => setSoComFaltas((v) => !v)}>Só com faltas</Button>
          <Button size="sm" variant={maisFaltasPrimeiro ? "default" : "outline"} aria-pressed={maisFaltasPrimeiro} onClick={() => setMaisFaltasPrimeiro((v) => !v)}>Mais faltas primeiro</Button>
          {totalColunas > VISIVEIS && (
            <Button size="sm" variant="outline" onClick={() => setTodos((v) => !v)}>{todos ? `Mostrar só os últimos ${VISIVEIS}` : `Mostrar todos os ${totalColunas} encontros`}</Button>
          )}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
          <li><span className={`mr-1 inline-block w-5 rounded text-center ${CLASSES.PRESENTE}`}>P</span>Presente</li>
          <li><span className={`mr-1 inline-block w-5 rounded text-center ${CLASSES.AUSENTE}`}>F</span>Falta</li>
          <li><span className={`mr-1 inline-block w-5 rounded text-center ${CLASSES.JUSTIFICADO}`}>J</span>Justificada</li>
          <li><span className="mr-1 inline-block w-5 rounded border text-center">–</span>Sem registro</li>
          <li><span className="mr-1 inline-block w-5 rounded bg-muted text-center">&nbsp;</span>Não era da turma na data</li>
        </ul>
      </CardHeader>
      <CardContent>
        {colunas.length === 0 ? (
          <EmptyState title="Nenhum encontro realizado" description="O mapa aparece assim que houver encontros com data passada." />
        ) : exibidas.length === 0 ? (
          <EmptyState title={soComFaltas ? "Nenhuma falta registrada" : "Nenhum catequizando"} description={soComFaltas ? "Nenhum catequizando tem falta nos encontros exibidos." : undefined} />
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-[9rem] bg-background">Catequizando</TableHead>
                  {colunas.map((e) => (
                    <TableHead key={e.id} className="px-1 text-center text-xs">
                      <Link className="underline-offset-2 hover:underline" to={`/catequista/encontros/${e.id}`} title={e.tema ?? "Abrir encontro"}>
                        {new Date(e.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                      </Link>
                    </TableHead>
                  ))}
                  <TableHead className="text-center">Faltas</TableHead>
                  <TableHead className="text-center">Presença</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {exibidas.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="sticky left-0 z-10 bg-background font-medium">{l.nome}{l.avisos.map((a) => <span key={a} className="block text-xs font-normal text-muted-foreground">{a}</span>)}</TableCell>
                    {l.celulas.map((c, i) => {
                      const data = new Date(colunas[i].data).toLocaleDateString("pt-BR");
                      if (c.tipo === "registro") {
                        return (
                          <TableCell key={i} className="p-1 text-center" aria-label={`${NOME[c.status]} em ${data}${c.status === "JUSTIFICADO" && c.motivo ? `, motivo: ${c.motivo}` : ""}${c.fora ? " (não era da turma na data)" : ""}`}>
                            <span className={`inline-block w-6 rounded text-xs leading-6 ${CLASSES[c.status]} ${c.fora ? "ring-1 ring-destructive" : ""}`} title={[c.fora ? "Registro de quem não era da turma na data" : "", c.status === "JUSTIFICADO" ? (c.motivo ? `Justificada: ${c.motivo}` : "Justificada") : ""].filter(Boolean).join(" · ") || undefined}>{LETRA[c.status]}</span>
                          </TableCell>
                        );
                      }
                      if (c.tipo === "pendente") return <TableCell key={i} className="p-1 text-center text-muted-foreground" aria-label={`Sem registro em ${data}`}>–</TableCell>;
                      return <TableCell key={i} className="bg-muted p-1" aria-label={`Não era da turma em ${data}`} />;
                    })}
                    <TableCell className={`text-center ${l.faltas > 0 ? "font-bold text-red-700" : "text-muted-foreground"}`}>{l.faltas}{l.justificadas > 0 && <span className="ml-1 text-xs font-normal text-amber-700" title="Faltas justificadas">(+{l.justificadas} J)</span>}</TableCell>
                    <TableCell className="text-center">{l.percentual === null ? "—" : `${l.percentual}%`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Presença = presentes ÷ chamadas registradas do catequizando (justificadas contam como registradas, não como presença). Mostra os últimos {VISIVEIS} encontros por padrão.</p>
      </CardContent>
    </Card>
  );
}
