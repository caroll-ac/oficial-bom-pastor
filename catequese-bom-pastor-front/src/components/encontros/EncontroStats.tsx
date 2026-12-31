import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EncontroStats } from '@/hooks/useEncontros';
import { Calendar, Users, TrendingUp } from 'lucide-react';

interface EncontroStatsProps {
  stats: EncontroStats;
  isLoading?: boolean;
}

export const EncontroStatsCard = ({
  stats,
  isLoading = false,
}: EncontroStatsProps) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total de Encontros</CardTitle>
          <Calendar className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {isLoading ? '-' : stats.totalEncontros}
          </div>
          <p className="text-xs text-muted-foreground">
            Desde o início do período
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Encontros Mês</CardTitle>
          <TrendingUp className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {isLoading ? '-' : stats.encontrosMes}
          </div>
          <p className="text-xs text-muted-foreground">
            Últimos 30 dias
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Participação Média</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {isLoading ? '-' : `${stats.participacaoMedia}%`}
          </div>
          <p className="text-xs text-muted-foreground">
            Taxa de presença
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
