import { useState, useEffect } from 'react';
import { getUnifiedAnalytics } from '../lib/api';
import type { UnifiedAnalyticsResponse } from '../types/analytics';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { MetricCard } from '../components/dashboard/MetricCard';
import { useAuth } from '../contexts/AuthContext';
import { parseISO, format } from 'date-fns';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Line, CartesianGrid, Legend, LineChart
} from 'recharts';
import { MonitorPlay, Code2, Clock, Calendar, Zap, Activity, Lightbulb, Folder, GitBranch } from 'lucide-react';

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

  return (
    <DashboardLayout>
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-text mb-2 tracking-tight">Analytics</h1>
          <p className="text-textMuted font-medium text-sm">
            Understand how you spend your development time.
          </p>
        </div>
        
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2 bg-background p-1.5 rounded-2xl border border-border/50 shadow-sm w-full sm:w-auto overflow-x-auto">
            {['ALL', 'VS_CODE', 'GITHUB', 'LEETCODE'].map(src => (
              <button
                key={src}
                type="button"
                onClick={() => setSource(src)}
                className={`px-4 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  source === src 
                    ? 'bg-primary text-white shadow-sm' 
                    : 'text-textMuted hover:bg-surface'
                }`}
              >
                {src === 'ALL' ? 'All' : src === 'VS_CODE' ? 'VS Code' : src === 'GITHUB' ? 'GitHub' : 'LeetCode'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-1 sm:flex-none">
            <div className="relative flex-1 sm:w-36">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input 
                type="date" 
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-background border border-border/50 text-sm font-medium rounded-2xl pl-9 pr-3 py-2.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 shadow-sm"
              />
            </div>
            <div className="text-textMuted font-medium text-sm">—</div>
            <div className="relative flex-1 sm:w-36">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input 
                type="date" 
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-background border border-border/50 text-sm font-medium rounded-2xl pl-9 pr-3 py-2.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 shadow-sm"
              />
            </div>
          </div>
          
          <button type="submit" disabled={loading} className="w-full sm:w-auto bg-text text-background px-6 py-2.5 rounded-full text-sm font-black hover:bg-text/80 transition-colors disabled:opacity-50 shadow-sm">
            {loading ? '...' : 'Apply'}
          </button>
        </form>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-3xl text-center mb-8">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchAnalytics}
            className="px-6 py-2.5 bg-white border border-red-200 rounded-full hover:bg-red-50 transition-colors text-red-700 text-sm font-semibold shadow-sm"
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <MetricCard 
              title="Coding Time" 
              subtitle="Last 30 Days"
              value={formatDuration(data.summary.codingTimeSeconds || 0)} 
              icon={<Clock size={20} />}
              iconBgColor="bg-surface-blue"
              iconTextColor="text-blue-500"
            />
            <MetricCard 
              title="Active Days" 
              subtitle="Last 30 Days"
              value={data.summary.activeDays || 0} 
              icon={<Calendar size={20} />}
              iconBgColor="bg-surface-lavender"
              iconTextColor="text-purple-500"
            />
            <MetricCard 
              title="Current Streak" 
              subtitle="Current"
              value={`${data.summary.currentStreak || 0} days`} 
              icon={<Zap size={20} />}
              iconBgColor="bg-surface-orange"
              iconTextColor="text-orange-500"
            />
            <MetricCard 
              title="Longest Streak" 
              subtitle="All Time"
              value={`${data.summary.longestStreak || 0} days`} 
              icon={<Activity size={20} />}
              iconBgColor="bg-primary/10"
              iconTextColor="text-primary"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Daily Coding Time */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm h-80 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <Clock size={16} /> Daily Coding Time
              </h3>
              <div className="flex-1 min-h-0">
                {data.dailyCodingTime && data.dailyCodingTime.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.dailyCodingTime.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" strokeOpacity={0.5} />
                      <XAxis dataKey="formattedDate" tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 600 }} axisLine={false} tickLine={false} dy={10} />
                      <YAxis tickFormatter={(v) => formatDuration(Number(v))} tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontWeight: 600 }}
                        labelFormatter={(l) => `Date: ${l}`}
                        formatter={(value: any) => [formatDuration(Number(value)), 'Coding Time']}
                      />
                      <Line type="monotone" dataKey="codingSeconds" name="Coding Time" stroke="var(--color-primary)" strokeWidth={3} dot={{ r: 0 }} activeDot={{ r: 6, fill: 'var(--color-primary)', stroke: 'var(--color-surface)', strokeWidth: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-textMuted font-medium">
                    No VS Code coding data for this period.
                  </div>
                )}
              </div>
            </div>

            {/* Chart 2: Activity By Source */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm h-80 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <Activity size={16} /> Activity by Source
              </h3>
              <div className="flex-1 min-h-0">
                {data.dailySourceActivity && data.dailySourceActivity.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.dailySourceActivity.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" strokeOpacity={0.5} />
                      <XAxis dataKey="formattedDate" tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 600 }} axisLine={false} tickLine={false} dy={10} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontWeight: 600 }}
                        labelFormatter={(l) => `Date: ${l}`}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 600, paddingTop: '10px' }} iconType="circle" />
                      <Line type="monotone" dataKey="vscodeSessions" name="VS Code" stroke="#3b82f6" strokeWidth={3} dot={false} activeDot={{ r: 5 }} />
                      <Line type="monotone" dataKey="githubActivities" name="GitHub" stroke="#1f2937" strokeWidth={3} dot={false} activeDot={{ r: 5 }} />
                      <Line type="monotone" dataKey="leetcodeActivities" name="LeetCode" stroke="#f59e0b" strokeWidth={3} dot={false} activeDot={{ r: 5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-textMuted font-medium text-sm">
                    No activity data available.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 3: Language Insights */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm h-80 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <Code2 size={16} /> Languages
              </h3>
              <div className="flex-1 min-h-0">
                {data.languages && data.languages.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.languages.slice(0, 5)} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                      <XAxis type="number" hide />
                      <YAxis dataKey="language" type="category" width={90} tick={{ fontSize: 12, fill: 'var(--color-text)', fontWeight: 700 }} axisLine={false} tickLine={false} />
                      <Tooltip 
                        cursor={{ fill: 'var(--color-background)', opacity: 0.5 }}
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontWeight: 600 }}
                        formatter={(val: any, name: any) => {
                           if (name === 'codingSeconds') return [formatDuration(val), 'Coding Time'];
                           return [val, String(name)];
                        }}
                      />
                      <Bar dataKey="codingSeconds" name="Coding Time" fill="var(--color-primary)" radius={[0, 8, 8, 0]} barSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-textMuted font-medium text-sm">
                    No language data available.
                  </div>
                )}
              </div>
            </div>

            {/* Source Summary */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm h-80 flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <MonitorPlay size={16} /> Source Summary
              </h3>
              {data.sourceSummary ? (
                <div className="flex-1 flex flex-col justify-center space-y-4">
                  <div className="flex items-center justify-between p-4 bg-background rounded-2xl border border-border/40">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-surface-blue rounded-xl flex items-center justify-center text-blue-500 shrink-0">
                        <MonitorPlay size={20} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-text">VS Code</p>
                        <p className="text-xs text-textMuted font-medium">Coding Time: {formatDuration(data.sourceSummary.vscode.codingSeconds)}</p>
                      </div>
                    </div>
                    <div className="text-sm font-black bg-surface px-3 py-1.5 rounded-lg border border-border/50">{data.sourceSummary.vscode.sessionCount} Sessions</div>
                  </div>
                  <div className="flex items-center justify-between p-4 bg-background rounded-2xl border border-border/40">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-text rounded-xl flex items-center justify-center text-background shrink-0">
                        <GitBranch size={20} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-text">GitHub</p>
                        <p className="text-xs text-textMuted font-medium">Activity events</p>
                      </div>
                    </div>
                    <div className="text-sm font-black bg-surface px-3 py-1.5 rounded-lg border border-border/50">{data.sourceSummary.github.activityCount} Commits</div>
                  </div>
                  <div className="flex items-center justify-between p-4 bg-background rounded-2xl border border-border/40">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-[#FFA116]/10 rounded-xl flex items-center justify-center text-[#FFA116] shrink-0">
                        <Code2 size={20} />
                      </div>
                      <div>
                        <p className="text-base font-bold text-text">LeetCode</p>
                        <p className="text-xs text-textMuted font-medium">Problem solving</p>
                      </div>
                    </div>
                    <div className="text-sm font-black bg-surface px-3 py-1.5 rounded-lg border border-border/50">{data.sourceSummary.leetcode.activityCount} Solved</div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-textMuted font-medium text-sm">
                  No source summary available.
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Project Insights */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <Folder size={16} /> Top Projects
              </h3>
              {data.projects && data.projects.length > 0 ? (
                <div className="space-y-4">
                  {data.projects.slice(0, 5).map(p => (
                    <div key={p.projectName} className="p-4 bg-background rounded-2xl border border-border/40">
                      <p className="text-base font-bold text-text mb-2 truncate">{p.projectName}</p>
                      <div className="flex gap-4 text-xs text-textMuted font-medium">
                        <span className="flex items-center gap-1"><MonitorPlay size={12}/> {formatDuration(p.vscodeCodingSeconds)}</span>
                        <span className="flex items-center gap-1"><GitBranch size={12}/> {p.githubActivityCount} commits</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 flex items-center justify-center text-textMuted font-medium text-sm">
                  No project data available.
                </div>
              )}
            </div>

            {/* Developer Insights */}
            <div className="bg-surface p-6 rounded-3xl border border-border/50 shadow-sm flex flex-col">
              <h3 className="text-sm font-bold uppercase tracking-wider text-textMuted mb-6 flex items-center gap-2">
                <Lightbulb size={16} /> Smart Insights
              </h3>
              {data.insights && data.insights.length > 0 ? (
                <ul className="space-y-4">
                  {data.insights.map((insight, idx) => (
                    <li key={idx} className="flex items-start gap-3 p-4 bg-primary/5 rounded-2xl border border-primary/10">
                      <div className="bg-primary/20 p-1.5 rounded-lg shrink-0 mt-0.5">
                        <Lightbulb size={16} className="text-primary" />
                      </div>
                      <span className="text-sm text-text font-medium leading-relaxed">{insight}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="py-12 flex items-center justify-center text-textMuted font-medium text-sm">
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
