import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { DailyActivityStat } from '../../types/stats';
import { formatDuration } from '../../utils/format';
import { parseISO, format } from 'date-fns';

export interface DailyActivityChartProps {
  data: DailyActivityStat[];
}

export function DailyActivityChart({ data }: DailyActivityChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-textMuted bg-surface border border-border rounded-md">
        No daily activity yet.
      </div>
    );
  }

  // Format the data for recharts
  const formattedData = data.map(item => ({
    ...item,
    formattedDate: format(parseISO(item.date), 'MMM d'),
  }));

  // Y-axis ticks - format seconds to readable duration
  const tickFormatter = (value: any) => {
    return formatDuration(Number(value) || 0);
  };

  return (
    <div className="h-80 w-full bg-surface border border-border rounded-md p-4">
      <h3 className="text-sm font-semibold text-textMuted mb-4">Daily Activity</h3>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={formattedData}
          margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
        >
          <XAxis 
            dataKey="formattedDate" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fill: '#888888', fontSize: 13 }}
            dy={10}
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tickFormatter={tickFormatter}
            tick={{ fill: '#888888', fontSize: 13 }}
          />
          <Tooltip 
            cursor={{ fill: 'var(--color-background)', opacity: 0.5 }}
            contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            formatter={(value: any) => [formatDuration(Number(value) || 0), 'Coding Time']}
            labelFormatter={(label) => `Date: ${label}`}
          />
          <Bar 
            dataKey="durationSeconds" 
            fill="var(--color-primary)" 
            radius={[4, 4, 0, 0]} 
            barSize={30}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
