'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { type LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  icon: LucideIcon;
  value: string;
  note: string;
  color?: string;
}

export function StatCard({ title, icon: Icon, value, note, color }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div className="flex flex-col">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className={cn("text-2xl font-bold", color)}>{value}</p>
          <p className="text-xs text-muted-foreground">{note}</p>
        </div>
        <Icon className={cn("h-8 w-8 text-muted-foreground", color)} />
      </CardContent>
    </Card>
  );
}
