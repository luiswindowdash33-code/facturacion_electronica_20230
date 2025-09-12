
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  icon: LucideIcon;
  value: string;
  note: string;
  color?: string;
  bgColor?: string;
}

export function StatCard({ title, icon: Icon, value, note, color, bgColor }: StatCardProps) {
  return (
    <Card className={cn("border-l-4", bgColor)}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="space-y-1">
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
          <div className={cn("text-3xl font-bold", color)}>{value}</div>
        </div>
        <div className="rounded-full bg-background p-3">
            <Icon className={cn("h-6 w-6", color)} />
        </div>
      </CardHeader>
      <CardContent className="pb-4">
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}
