import type { DailyActivityStat } from '../../types/stats';
import { formatDuration } from '../../utils/format';
import { parseISO, format } from 'date-fns';

export interface ActivitySummaryProps {
  dailyActivity: DailyActivityStat[];
}

export function ActivitySummary({ dailyActivity }: ActivitySummaryProps) {
  // Show recent days first
  const sortedActivity = [...dailyActivity].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return (
    <div className="mt-8">
      <h3 className="text-lg font-semibold text-text mb-4">Activity</h3>
      
      {sortedActivity.length === 0 ? (
        <div className="bg-surface border border-border p-6 rounded-md text-textMuted text-center">
          No coding activity yet.
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-md overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-background/50 border-b border-border">
                <th className="py-3 px-4 text-sm font-medium text-textMuted w-1/2">Date</th>
                <th className="py-3 px-4 text-sm font-medium text-textMuted w-1/2">Coding time</th>
              </tr>
            </thead>
            <tbody>
              {sortedActivity.map((activity) => (
                <tr key={activity.date} className="border-b border-border last:border-b-0 hover:bg-background/30 transition-colors">
                  <td className="py-3 px-4 text-sm text-text">
                    {format(parseISO(activity.date), 'MMM d, yyyy')}
                  </td>
                  <td className="py-3 px-4 text-sm text-text font-mono">
                    {formatDuration(activity.durationSeconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
