import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/button";

export const BASE = "/gestao-portal";

/** Moldura comum das páginas da Gestão do Portal (menu do perfil vem do DashboardShell). */
export function GestaoShell({ title, description, voltar, children }: { title: string; description: string; voltar?: { to: string; label: string }; children: ReactNode }) {
  return (
    <DashboardShell title={title} description={description}>
      {voltar && (
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link to={voltar.to}><ArrowLeft className="mr-2 h-4 w-4" />{voltar.label}</Link>
          </Button>
        </div>
      )}
      {children}
    </DashboardShell>
  );
}
