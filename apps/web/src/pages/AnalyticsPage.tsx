import { useState, useEffect } from 'react';
import { getUnifiedAnalytics } from '../lib/api';
import type { UnifiedAnalyticsResponse } from '../types/analytics';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { StatCard } from '../components/dashboard/StatCard';
import { useAuth } from '../contexts/AuthContext';
import { parseISO, format } from 'date-fns';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Line, CartesianGrid, Legend, LineChart
} from 'recharts';
import { MonitorPlay, Code2 } from 'lucide-react';

export function AnalyticsPage() {
  const { logout } = useAuth();
  const [data, setData] = useState<UnifiedAnalyticsResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30);
  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [source, setSource] = useState('ALL');

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getUnifiedAnalytics({ startDate, endDate, source });
      if (res.success) {
        setData(res.data);
      } else {
        setError('Unable to load your analytics.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError(err.data?.error?.message || 'Unable to load your analytics.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchAnalytics();
  };

  const handleSourceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSource(e.target.value);
  };

  return (
    <DashboardLayout>
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-text mb-2">Analytics</h2>
        <p className="text-textMuted text-sm mb-6">
          Understand how you spend your development time.
        </p>
        
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-4 items-end bg-surface p-4 rounded-xl border border-border shadow-sm">
          <div>
            <label htmlFor="startDate" className="block text-xs text-textMuted mb-1">Start Date</label>
            <input 
              type="date" 
              id="startDate"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-background text-text border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="endDate" className="block text-xs text-textMuted mb-1">End Date</label>
            <input 
              type="date" 
              id="endDate"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-background text-text border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="source" className="block text-xs text-textMuted mb-1">Source</label>
            <select 
              id="source"
              value={source}
              onChange={handleSourceChange}
              className="bg-background text-text border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="ALL">All Sources</option>
              <option value="VS_CODE">VS Code</option>
              <option value="GITHUB">GitHub</option>
              <option value="LEETCODE">LeetCode</option>
            </select>
          </div>
          <button type="submit" disabled={loading} className="bg-primary text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
            {loading ? 'Loading...' : 'Apply Filter'}
          </button>
        </form>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-xl text-center">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchAnalytics}
            className="px-4 py-2 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors text-red-700 text-sm font-medium shadow-sm"
          >
            Retry
          </button>
        </div>
      ) : loading && !data ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        </div>
      ) : data ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Coding Time" value={formatDuration(data.summary.codingTimeSeconds || 0)} />
            <StatCard title="Active Days" value={data.summary.activeDays || 0} />
            <StatCard title="Current Streak" value={`${data.summary.currentStreak || 0} days`} />
            <StatCard title="Longest Streak" value={`${data.summary.longestStreak || 0} days`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Daily Coding Time */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Daily Coding Time</h3>
              {data.dailyCodingTime && data.dailyCodingTime.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailyCodingTime.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="formattedDate" tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} dy={10} />
                    <YAxis tickFormatter={(v) => formatDuration(Number(v))} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                      labelFormatter={(l) => `Date: ${l}`}
                      formatter={(value: any) => [formatDuration(Number(value)), 'Coding Time']}
                    />
                    <Line type="monotone" dataKey="codingSeconds" name="Coding Time" stroke="var(--color-primary)" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted">
                  No VS Code coding data for this period.
                </div>
              )}
            </div>

            {/* Chart 2: Activity By Source */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Activity by Source</h3>
              {data.dailySourceActivity && data.dailySourceActivity.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.dailySourceActivity.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="formattedDate" tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} dy={10} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                      labelFormatter={(l) => `Date: ${l}`}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Line type="monotone" dataKey="vscodeSessions" name="VS Code Sessions" stroke="var(--color-primary)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="githubActivities" name="GitHub Commits" stroke="#374151" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="leetcodeActivities" name="LeetCode Problems" stroke="#f59e0b" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No activity data available.
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 3: Language Insights */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">VS Code Coding by Language</h3>
              {data.languages && data.languages.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.languages.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="language" type="category" width={100} tick={{ fontSize: 12, fill: 'var(--color-text)' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      cursor={{ fill: 'transparent' }}
                      contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                      formatter={(val: any, name: any) => {
                         if (name === 'codingSeconds') return [formatDuration(val), 'Coding Time'];
                         return [val, String(name)];
                      }}
                    />
                    <Bar dataKey="codingSeconds" name="Coding Time" fill="var(--color-primary)" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No language data available.
                </div>
              )}
            </div>

            {/* Source Summary */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80 flex flex-col">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Source Summary</h3>
              {data.sourceSummary ? (
                <div className="flex-1 flex flex-col justify-center space-y-4">
                  <div className="flex items-center justify-between p-3 bg-background rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <MonitorPlay size={20} className="text-primary" />
                      <div>
                        <p className="text-sm font-medium">VS Code</p>
                        <p className="text-xs text-textMuted">Coding Time: {formatDuration(data.sourceSummary.vscode.codingSeconds)}</p>
                      </div>
                    </div>
                    <div className="text-sm font-medium">{data.sourceSummary.vscode.sessionCount} Sessions</div>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-background rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-5 h-5 bg-gray-800 rounded-full flex items-center justify-center text-white text-xs font-bold mr-3">
                        G
                      </div>
                      <div>
                        <p className="text-sm font-medium">GitHub</p>
                        <p className="text-xs text-textMuted">Activity events</p>
                      </div>
                    </div>
                    <div className="text-sm font-medium">{data.sourceSummary.github.activityCount} Commits</div>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-background rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <Code2 size={20} className="text-amber-500" />
                      <div>
                        <p className="text-sm font-medium">LeetCode</p>
                        <p className="text-xs text-textMuted">Problem solving</p>
                      </div>
                    </div>
                    <div className="text-sm font-medium">{data.sourceSummary.leetcode.activityCount} Problems Solved</div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No source summary available.
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Project Insights */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Project Insights</h3>
              {data.projects && data.projects.length > 0 ? (
                <div className="space-y-3">
                  {data.projects.slice(0, 5).map(p => (
                    <div key={p.projectName} className="p-3 bg-background rounded-lg border border-border">
                      <p className="text-sm font-medium mb-1">{p.projectName}</p>
                      <div className="flex gap-4 text-xs text-textMuted">
                        <span>VS Code: {formatDuration(p.vscodeCodingSeconds)} ({p.vscodeSessionCount} sessions)</span>
                        <span>GitHub: {p.githubActivityCount} commits</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 flex items-center justify-center text-textMuted text-sm">
                  No project data available.
                </div>
              )}
            </div>

            {/* Developer Insights */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Insights</h3>
              {data.insights && data.insights.length > 0 ? (
                <ul className="space-y-3">
                  {data.insights.map((insight, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-text">
                      <span className="text-primary mt-0.5">•</span>
                      <span>{insight}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="py-10 flex items-center justify-center text-textMuted text-sm">
                  Not enough data to generate insights.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
