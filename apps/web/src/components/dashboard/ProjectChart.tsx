import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import type { ProjectStat } from '../../types/stats';
import { formatDuration } from '../../utils/format';

export interface ProjectChartProps {
  data: ProjectStat[];
}

export function ProjectChart({ data }: ProjectChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-textMuted bg-surface border border-border rounded-md">
        No project data yet.
      </div>
    );
  }

  // recharts expects a flat object array, our type already matches: { projectName, durationSeconds }
  return (
    <div className="h-80 w-full bg-surface border border-border rounded-md p-4">
      <h3 className="text-sm font-semibold text-textMuted mb-4">Time by Project</h3>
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
            dataKey="projectName" 
            axisLine={false} 
            tickLine={false} 
            width={120} 
            tick={{ fill: '#888888', fontSize: 13 }}
          />
          <Tooltip 
            cursor={{ fill: 'var(--color-background)', opacity: 0.5 }}
            contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
            formatter={(value: any) => [formatDuration(Number(value) || 0), 'Coding Time']}
          />
          <Bar 
            dataKey="durationSeconds" 
            fill="var(--color-primary)" 
            radius={[0, 4, 4, 0]} 
            barSize={20}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
