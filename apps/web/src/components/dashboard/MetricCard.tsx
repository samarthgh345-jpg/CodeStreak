import type { ReactNode } from 'react';

export interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: ReactNode;
  iconBgColor?: string;
  iconTextColor?: string;
}

export function MetricCard({ title, value, subtitle, icon, iconBgColor = 'bg-primary/10', iconTextColor = 'text-primary' }: MetricCardProps) {
  return (
    <div className="bg-surface rounded-3xl p-6 shadow-sm border border-border/50 flex flex-col hover:shadow-md transition-shadow h-full">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-semibold text-textMuted">{title}</span>
        <div className={`p-2.5 rounded-2xl ${iconBgColor} ${iconTextColor}`}>
          {icon}
        </div>
      </div>
      <div className="mt-auto">
        <div className="text-4xl font-black text-text mb-2 tracking-tight">{value}</div>
        <div className="text-sm text-textMuted font-medium">{subtitle}</div>
      </div>
    </div>
  );
}
