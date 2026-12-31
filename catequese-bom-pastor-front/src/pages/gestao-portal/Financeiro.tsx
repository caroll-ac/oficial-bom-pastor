import { useCallback, useState } from "react";
import { ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoGet, moeda } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

export type Soma = { quantidade: number; valorCentavos: number };
export type Resumo = { confirmadas: Soma; pendentes: Soma; rejeitadasCanceladas: Soma; reembolsadas: Soma; porMes: ({ mes: string } & Soma)[] };
type Vendas = Resumo & { aviso: string; porParceiro: ({ parceiroId: string; parceiro: string } & Omit<Resumo, "porMes">)[] };

export function FiltroPeriodo({ de, ate, setDe, setAte }: { de: string; ate: string; setDe: (v: string) => void; setAte: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1"><Label htmlFor="f-de">De</Label><Input id="f-de" type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} className="w-44" /></div>
      <div className="space-y-1"><Label htmlFor="f-ate">Até</Label><Input id="f-ate" type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} className="w-44" /></div>
    </div>
  );
}

export default function Financeiro() {
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const buscar = useCallback(() => {
    const q = new URLSearchParams();
    if (de) q.set("de", de);
    if (ate) q.set("ate", ate);
    const qs = q.toString();
    return gestaoGet<Vendas>(`/financeiro/vendas${qs ? `?${qs}` : ""}`);
  }, [de, ate]);
  const { dados: v, erro, carregando } = useCarregar(buscar);

  return (
    <GestaoShell title="Acompanhamento financeiro" description="Vendas dos parceiros. Os valores pertencem aos parceiros e não são receita da catequese." voltar={{ to: BASE, label: "Gestão do Portal" }}>
      <FiltroPeriodo de={de} ate={ate} setDe={setDe} setAte={setAte} />
      {erro && <ErrorState message={erro} />}
      {carregando && <LoadingState />}
      {v && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Vendas confirmadas" value={v.confirmadas.quantidade} hint={`Valor bruto ${moeda(v.confirmadas.valorCentavos)}`} tone="success" />
            <StatCard label="Pendentes" value={v.pendentes.quantidade} hint={`${moeda(v.pendentes.valorCentavos)} — não contam`} />
            <StatCard label="Rejeitadas/canceladas" value={v.rejeitadasCanceladas.quantidade} tone="warning" />
            <StatCard label="Reembolsadas" value={v.reembolsadas.quantidade} hint={moeda(v.reembolsadas.valorCentavos)} />
          </div>
          <Card>
            <CardHeader><CardTitle>Por parceiro</CardTitle><CardDescription>{v.aviso}</CardDescription></CardHeader>
            <CardContent>
              {v.porParceiro.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma venda no período.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Parceiro</TableHead><TableHead className="text-right">Confirmadas</TableHead><TableHead className="text-right">Valor bruto</TableHead><TableHead className="text-right">Pendentes</TableHead><TableHead className="text-right">Rejeit./cancel.</TableHead><TableHead className="text-right">Reembolsos</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {v.porParceiro.map((p) => (
                      <TableRow key={p.parceiroId}>
                        <TableCell className="font-medium">{p.parceiro}</TableCell>
                        <TableCell className="text-right">{p.confirmadas.quantidade}</TableCell>
                        <TableCell className="text-right">{moeda(p.confirmadas.valorCentavos)}</TableCell>
                        <TableCell className="text-right">{p.pendentes.quantidade}</TableCell>
                        <TableCell className="text-right">{p.rejeitadasCanceladas.quantidade}</TableCell>
                        <TableCell className="text-right">{p.reembolsadas.quantidade}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Por mês (confirmadas)</CardTitle></CardHeader>
            <CardContent>
              {v.porMes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem vendas confirmadas.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Mês</TableHead><TableHead className="text-right">Vendas</TableHead><TableHead className="text-right">Valor bruto</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {v.porMes.map((m) => (
                      <TableRow key={m.mes}><TableCell>{m.mes.split("-").reverse().join("/")}</TableCell><TableCell className="text-right">{m.quantidade}</TableCell><TableCell className="text-right">{moeda(m.valorCentavos)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </GestaoShell>
  );
}
