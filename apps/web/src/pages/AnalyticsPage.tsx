import { useState, useEffect } from 'react';
import { getUnifiedAnalytics } from '../lib/api';
import type { UnifiedAnalyticsResponse } from '../types/analytics';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { StatCard } from '../components/dashboard/StatCard';
import { useAuth } from '../contexts/AuthContext';
import { parseISO, format } from 'date-fns';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ComposedChart, Line, CartesianGrid, Legend, Cell, PieChart, Pie
} from 'recharts';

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
              <option value="VSCODE">VS Code</option>
              <option value="GITHUB">GitHub</option>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {data.summary.codingTimeSeconds > 0 && (
              <StatCard title="Coding Time" value={formatDuration(data.summary.codingTimeSeconds)} />
            )}
            {data.summary.totalSessions > 0 && (
              <StatCard title="Sessions" value={data.summary.totalSessions} />
            )}
            {data.summary.totalActivities > 0 && (
              <StatCard title="Activities" value={data.summary.totalActivities} />
            )}
            {data.summary.codingDays > 0 && (
              <StatCard title="Coding Days" value={data.summary.codingDays} />
            )}
            {data.summary.githubCommits > 0 && (
              <StatCard title="GitHub Commits" value={data.summary.githubCommits} />
            )}
            {data.summary.averageSessionSeconds > 0 && (
              <StatCard title="Average Session" value={formatDuration(data.summary.averageSessionSeconds)} />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Most Active Day</h3>
              {data.highlights.mostActiveDay ? (
                <>
                  <div className="text-lg font-bold text-text">{data.highlights.mostActiveDay.date}</div>
                  <div className="text-sm text-primary">
                    {data.highlights.mostActiveDay.codingTimeSeconds > 0 
                      ? formatDuration(data.highlights.mostActiveDay.codingTimeSeconds)
                      : `${data.highlights.mostActiveDay.activityCount} activities`}
                  </div>
                </>
              ) : (
                <div className="text-textMuted">No activity</div>
              )}
            </div>
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Top Language</h3>
              {data.highlights.topLanguage ? (
                <>
                  <div className="text-lg font-bold text-text">{data.highlights.topLanguage.language}</div>
                  <div className="text-sm text-primary">
                     {data.highlights.topLanguage.codingTimeSeconds > 0 
                        ? formatDuration(data.highlights.topLanguage.codingTimeSeconds)
                        : `${data.highlights.topLanguage.activityCount} activities`}
                  </div>
                </>
              ) : (
                <div className="text-textMuted">No languages</div>
              )}
            </div>
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm">
              <h3 className="text-sm text-textMuted mb-2">Top Project</h3>
              {data.highlights.topProject ? (
                <>
                  <div className="text-lg font-bold text-text">{data.highlights.topProject.project}</div>
                  <div className="text-sm text-primary">
                    {data.highlights.topProject.codingTimeSeconds > 0 
                        ? formatDuration(data.highlights.topProject.codingTimeSeconds)
                        : `${data.highlights.topProject.activityCount} activities`}
                  </div>
                </>
              ) : (
                <div className="text-textMuted">No projects</div>
              )}
            </div>
          </div>

          {/* Chart 1: Daily Activity */}
          <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
            <h3 className="text-sm font-semibold text-textMuted mb-4">Daily Activity</h3>
            {data.dailyActivity.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.dailyActivity.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                  <XAxis dataKey="formattedDate" tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} dy={10} />
                  
                  {source !== 'GITHUB' && (
                    <YAxis yAxisId="left" tickFormatter={(v) => formatDuration(Number(v))} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} />
                  )}
                  {source !== 'VSCODE' && (
                    <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} />
                  )}
                  
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                    labelFormatter={(l) => `Date: ${l}`}
                    formatter={(value: any, name: any) => {
                      if (name === 'codingTimeSeconds') return [formatDuration(Number(value)), 'Coding Time'];
                      if (name === 'totalActivities') return [value, 'Activity Count'];
                      return [value, String(name)];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  
                  {source !== 'GITHUB' && (
                    <Bar yAxisId="left" dataKey="codingTimeSeconds" name="Coding Time" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  )}
                  {source !== 'VSCODE' && (
                    <Line yAxisId="right" type="monotone" dataKey="totalActivities" name="Activity Count" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-textMuted">
                No activity in this period.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart 2: Activity By Source */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Activity by Source</h3>
              {data.activityBySource.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.activityBySource} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5}>
                      {data.activityBySource.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.source === 'GITHUB' ? '#374151' : 'var(--color-primary)'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No source data available.
                </div>
              )}
            </div>

            {/* Chart 3: Top Projects */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Top Projects</h3>
              {data.activityByProject.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.activityByProject.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="project" type="category" width={100} tick={{ fontSize: 12, fill: 'var(--color-text)' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      cursor={{ fill: 'transparent' }}
                      contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                      formatter={(_val: any, _name: any, props: any) => {
                         if (props.payload.codingTimeSeconds > 0) return [formatDuration(props.payload.codingTimeSeconds), 'Coding Time'];
                         return [props.payload.activityCount, 'Activity Count'];
                      }}
                    />
                    <Bar dataKey={source === 'GITHUB' ? 'activityCount' : 'codingTimeSeconds'} fill="var(--color-primary)" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No project data available.
                </div>
              )}
            </div>

            {/* Chart 4: Top Languages */}
            <div className="bg-surface p-4 rounded-xl border border-border shadow-sm h-80">
              <h3 className="text-sm font-semibold text-textMuted mb-4">Language Activity</h3>
              {data.activityByLanguage.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.activityByLanguage.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="language" type="category" width={80} tick={{ fontSize: 12, fill: 'var(--color-text)' }} axisLine={false} tickLine={false} />
                    <Tooltip 
                      cursor={{ fill: 'transparent' }}
                      contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px' }}
                      formatter={(_val: any, _name: any, props: any) => {
                         if (props.payload.codingTimeSeconds > 0) return [formatDuration(props.payload.codingTimeSeconds), 'Coding Time'];
                         return [props.payload.activityCount, 'Activity Count'];
                      }}
                    />
                    <Bar dataKey={source === 'GITHUB' ? 'activityCount' : 'codingTimeSeconds'} fill="#10b981" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted text-sm">
                  No language data available.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </DashboardLayout>
  );
}
