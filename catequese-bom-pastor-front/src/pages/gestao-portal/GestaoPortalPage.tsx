import { useCallback } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, HeartHandshake, Images, LineChart, Music, Package, Store } from "lucide-react";
import { ErrorState, LoadingState, StatCard } from "@/components/layout/PageStates";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useCarregar } from "@/hooks/useCarregar";
import { gestaoGet } from "@/lib/portal";
import { BASE, GestaoShell } from "./comum";

type Resumo = {
  parceirosAtivos: number;
  produtosPublicados: number;
  albunsPublicados: number;
  albunsRascunho: number;
  musicasPublicadas: number;
  vendasConfirmadas: number;
  doacoesConfirmadas: number;
  matriculaAtiva: boolean;
  checkoutAtivo: boolean;
};

export default function GestaoPortalPage() {
  const buscar = useCallback(() => gestaoGet<Resumo>("/resumo"), []);
  const { dados: r, erro, carregando } = useCarregar(buscar);

  const secoes = [
    { to: `${BASE}/matricula`, icon: CalendarCheck, titulo: "Matrícula e rematrícula", texto: "Período da matrícula pública e data de abertura da rematrícula.", info: r ? (r.matriculaAtiva ? "Ativa" : "Desligada") : "" },
    { to: `${BASE}/parceiros`, icon: Store, titulo: "Parceiros", texto: "Cadastro, destaque e conta Mercado Pago.", info: r ? `${r.parceirosAtivos} ativo(s)` : "" },
    { to: `${BASE}/produtos`, icon: Package, titulo: "Produtos", texto: "Preço, disponibilidade, imagens e publicação.", info: r ? `${r.produtosPublicados} publicado(s)` : "" },
    { to: `${BASE}/galeria`, icon: Images, titulo: "Galeria", texto: "Álbuns, fotos e autorização de uso de imagem.", info: r ? `${r.albunsPublicados} publicado(s), ${r.albunsRascunho} rascunho(s)` : "" },
    { to: `${BASE}/musicas`, icon: Music, titulo: "Músicas", texto: "Biblioteca com links do YouTube por etapa.", info: r ? `${r.musicasPublicadas} publicada(s)` : "" },
    { to: `${BASE}/doacoes`, icon: HeartHandshake, titulo: "Doações", texto: "Conta, valores sugeridos e acompanhamento.", info: r ? `${r.doacoesConfirmadas} confirmada(s)` : "" },
    { to: `${BASE}/financeiro`, icon: LineChart, titulo: "Acompanhamento financeiro", texto: "Vendas dos parceiros por período e parceiro.", info: r ? `${r.vendasConfirmadas} venda(s) confirmada(s)` : "" },
  ];

  return (
    <GestaoShell title="Gestão do Portal" description="Conteúdo público, parceiros, galeria, músicas, matrículas e contribuições em um só lugar.">
      {erro && <ErrorState message={erro} />}
      {carregando && <LoadingState />}
      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Parceiros ativos" value={r.parceirosAtivos} />
            <StatCard label="Produtos publicados" value={r.produtosPublicados} />
            <StatCard label="Álbuns publicados" value={r.albunsPublicados} hint={`${r.albunsRascunho} em rascunho`} />
            <StatCard label="Matrícula pública" value={r.matriculaAtiva ? "Ativa" : "Desligada"} tone={r.matriculaAtiva ? "success" : "default"} />
          </div>
          {!r.checkoutAtivo && (
            <p role="status" className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
              Pagamentos online <Badge variant="outline">desativados</Badge> no servidor. Compras e doações só começam depois da configuração das credenciais e da autorização do Administrador.
            </p>
          )}
        </>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {secoes.map((s) => (
          <Link key={s.to} to={s.to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardContent className="flex gap-3 p-4">
                <s.icon className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden />
                <div className="space-y-1">
                  <h2 className="font-semibold">{s.titulo}</h2>
                  <p className="text-sm text-muted-foreground">{s.texto}</p>
                  {s.info && <p className="text-xs text-muted-foreground">{s.info}</p>}
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </GestaoShell>
  );
}
