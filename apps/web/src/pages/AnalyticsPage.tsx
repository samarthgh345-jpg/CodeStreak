import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import type { SessionInsights } from '../types/insights';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { StatCard } from '../components/dashboard/StatCard';
import { ProjectChart } from '../components/dashboard/ProjectChart';
import { LanguageChart } from '../components/dashboard/LanguageChart';
import { DailyActivityChart } from '../components/dashboard/DailyActivityChart';
import { useAuth } from '../contexts/AuthContext';

export function AnalyticsPage() {
  const { logout } = useAuth();
  const [insights, setInsights] = useState<SessionInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Default to 30 days ago
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30);
  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);

  const fetchInsights = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/sessions/insights?startDate=${startDate}&endDate=${endDate}`);
      if (res.success) {
        setInsights(res.data);
      } else {
        setError(res.error?.message || 'Unable to load your insights.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError(err.message || 'Unable to load your insights.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchInsights();
  };

  return (
    <DashboardLayout title="Activity Insights">
      <div className="mb-8">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-4 items-end bg-surface p-4 rounded-md border border-border shadow-sm">
          <div>
            <label htmlFor="startDate" className="block text-sm text-textMuted mb-1">Start Date</label>
            <input 
              type="date" 
              id="startDate"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-background text-text border border-border rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="endDate" className="block text-sm text-textMuted mb-1">End Date</label>
            <input 
              type="date" 
              id="endDate"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-background text-text border border-border rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button type="submit" disabled={loading} className="bg-primary text-white px-4 py-2 rounded text-sm hover:bg-primary/90 transition-colors disabled:opacity-50">
            {loading ? 'Loading...' : 'Apply Filter'}
          </button>
        </form>
      </div>

      {loading && !insights ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          Loading insights...
        </div>
      ) : error ? (
        <div className="bg-red-900/20 border border-red-500/50 p-6 rounded-md text-center">
          <p className="text-red-400 mb-4">{error}</p>
          <button 
            onClick={fetchInsights}
            className="px-4 py-2 bg-surface border border-border rounded hover:bg-background transition-colors text-text text-sm"
          >
            Retry
          </button>
        </div>
      ) : insights ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard 
              title="Coding Time" 
              value={formatDuration(insights.summary.totalCodingSeconds)} 
            />
            <StatCard 
              title="Sessions" 
              value={insights.summary.totalSessions} 
            />
            <StatCard 
              title="Coding Days" 
              value={insights.summary.codingDays} 
            />
            <StatCard 
              title="Average Session" 
              value={formatDuration(insights.summary.averageSessionSeconds)} 
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface p-4 rounded-md border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Most Active Day</h3>
              {insights.mostActiveDay ? (
                <>
                  <div className="text-lg font-bold text-text">{insights.mostActiveDay.date}</div>
                  <div className="text-sm text-primary">{formatDuration(insights.mostActiveDay.codingSeconds)}</div>
                </>
              ) : (
                <div className="text-textMuted">No activity</div>
              )}
            </div>
            <div className="bg-surface p-4 rounded-md border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Top Language</h3>
              {insights.mostActiveLanguage ? (
                <>
                  <div className="text-lg font-bold text-text">{insights.mostActiveLanguage.language}</div>
                  <div className="text-sm text-primary">{formatDuration(insights.mostActiveLanguage.codingSeconds)}</div>
                </>
              ) : (
                <div className="text-textMuted">No languages</div>
              )}
            </div>
            <div className="bg-surface p-4 rounded-md border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Top Project</h3>
              {insights.mostActiveProject ? (
                <>
                  <div className="text-lg font-bold text-text">{insights.mostActiveProject.project}</div>
                  <div className="text-sm text-primary">{formatDuration(insights.mostActiveProject.codingSeconds)}</div>
                </>
              ) : (
                <div className="text-textMuted">No projects</div>
              )}
            </div>
          </div>

          <div>
            <DailyActivityChart data={insights.dailyActivity.map(d => ({ date: d.date, durationSeconds: d.codingSeconds }))} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ProjectChart data={insights.byProject.map(p => ({ projectName: p.project, durationSeconds: p.codingSeconds }))} />
            <LanguageChart data={insights.byLanguage.map(l => ({ language: l.language, durationSeconds: l.codingSeconds }))} />
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}

