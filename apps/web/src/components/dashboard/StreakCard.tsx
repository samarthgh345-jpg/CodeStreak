import type { StreakStats } from '../../types/stats';

export interface StreakCardProps {
  streak: StreakStats;
}

export function StreakCard({ streak }: StreakCardProps) {
  if (streak.currentStreak === 0 && streak.longestStreak === 0) {
    return (
      <div className="bg-surface border border-border p-6 rounded-md shadow-sm mb-6">
        <h3 className="text-sm font-medium text-textMuted mb-2">🔥 Current Streak</h3>
        <p className="text-3xl font-bold text-text mb-2">0 days</p>
        <p className="text-sm text-textMuted">Start coding to build your streak.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border p-6 rounded-md shadow-sm mb-6 flex flex-col md:flex-row md:items-end justify-between gap-6">
      <div>
        <h3 className="text-sm font-medium text-textMuted mb-2">🔥 Current Streak</h3>
        <p className="text-4xl font-bold text-primary">{streak.currentStreak} days</p>
      </div>
      
      <div className="flex gap-8">
        <div>
          <h4 className="text-xs font-medium text-textMuted uppercase mb-1">Longest</h4>
          <p className="text-xl font-bold text-text">{streak.longestStreak} days</p>
        </div>
        <div>
          <h4 className="text-xs font-medium text-textMuted uppercase mb-1">Coding Days</h4>
          <p className="text-xl font-bold text-text">{streak.codingDays}</p>
        </div>
      </div>
    </div>
  );
}
