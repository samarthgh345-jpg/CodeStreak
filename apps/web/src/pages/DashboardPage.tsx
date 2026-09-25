import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import type { SessionStats, StreakStats } from '../types/stats';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { StatCard } from '../components/dashboard/StatCard';
import { ActivitySummary } from '../components/dashboard/ActivitySummary';
import { StreakCard } from '../components/dashboard/StreakCard';
import { useAuth } from '../contexts/AuthContext';

export function DashboardPage() {
  const { logout } = useAuth();
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [streak, setStreak] = useState<StreakStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [streakError, setStreakError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setStatsError(null);
    setStreakError(null);
    try {
      const [statsRes, streakRes] = await Promise.all([
        apiFetch('/api/sessions/stats').catch((err) => {
          if (err.status === 401) throw err;
          return { success: false, error: { message: 'Unable to load your coding statistics.' } };
        }),
        apiFetch('/api/sessions/streak').catch((err) => {
          if (err.status === 401) throw err;
          return { success: false, error: { message: 'Unable to load your streak information.' } };
        })
      ]);
      
      if (statsRes.success) {
        setStats(statsRes.data);
      } else {
        setStatsError(statsRes.error?.message || 'Unable to load your coding statistics.');
      }

      if (streakRes.success) {
        setStreak(streakRes.data);
      } else {
        setStreakError(streakRes.error?.message || 'Unable to load your streak information.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const calculateAverage = () => {
    if (!stats || stats.totalSessions === 0) return 0;
    return Math.floor(stats.totalDurationSeconds / stats.totalSessions);
  };

  return (
    <DashboardLayout title="Overview">
      {loading ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          Loading dashboard...
        </div>
      ) : (
        <>
          {streakError ? (
            <div className="bg-red-900/10 border border-red-500/30 p-4 rounded-md mb-6 text-sm text-red-400">
              {streakError}
            </div>
          ) : streak ? (
            <StreakCard streak={streak} />
          ) : null}

          {statsError ? (
            <div className="bg-red-900/10 border border-red-500/30 p-4 rounded-md mb-6 text-sm text-red-400 text-center">
              <p className="mb-2">{statsError}</p>
              <button 
                onClick={fetchData}
                className="px-4 py-2 bg-surface border border-border rounded hover:bg-background transition-colors text-text text-sm"
              >
                Retry
              </button>
            </div>
          ) : stats ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6">
                <StatCard 
                  title="Coding Time" 
                  value={formatDuration(stats.totalDurationSeconds)} 
                />
                <StatCard 
                  title="Sessions" 
                  value={stats.totalSessions} 
                />
                <StatCard 
                  title="Average Session" 
                  value={formatDuration(calculateAverage())} 
                />
              </div>

              <ActivitySummary dailyActivity={stats.dailyActivity} />
            </>
          ) : null}
        </>
      )}
    </DashboardLayout>
  );
}
