import { Link } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";
import { PARENT_NAV_ITEMS } from "@/lib/sidebarNavItems";

export default function FuncionalidadeIndisponivel({ title, responsavel = false }: { title: string; responsavel?: boolean }) {
  const message = <p role="status">Esta funcionalidade está indisponível no momento. Entre em contato com a secretaria para mais informações.</p>;
  if (responsavel) {
    return <DashboardShell items={PARENT_NAV_ITEMS} title={title} description="Funcionalidade indisponível">{message}</DashboardShell>;
  }
  return <MainLayout>
    <section className="container mx-auto space-y-4 px-4 py-16">
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      {message}
      <Button asChild><Link to="/">Voltar à Home</Link></Button>
    </section>
  </MainLayout>;
}
