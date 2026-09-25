import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { LanguageStat } from '../../types/stats';
import { formatDuration } from '../../utils/format';

export interface LanguageChartProps {
  data: LanguageStat[];
}

export function LanguageChart({ data }: LanguageChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-textMuted bg-surface border border-border rounded-md">
        No language data yet.
      </div>
    );
  }

  return (
    <div className="h-80 w-full bg-surface border border-border rounded-md p-4">
      <h3 className="text-sm font-semibold text-textMuted mb-4">Time by Language</h3>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 30, left: 20, bottom: 0 }}
        >
          <XAxis 
            type="number" 
            hide 
          />
          <YAxis 
            type="category" 
            dataKey="language" 
            axisLine={false} 
            tickLine={false} 
            width={100} 
            tick={{ fill: '#888888', fontSize: 13 }}
          />
          <Tooltip 
            cursor={{ fill: 'var(--color-background)', opacity: 0.5 }}
            contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            formatter={(value: any) => [formatDuration(Number(value) || 0), 'Coding Time']}
          />
          <Bar 
            dataKey="durationSeconds" 
            fill="#8B5CF6" /* Using a generic purple for variety if allowed, or stick to primary */
            radius={[0, 4, 4, 0]} 
            barSize={20}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
