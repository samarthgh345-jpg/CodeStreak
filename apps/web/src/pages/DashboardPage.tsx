import { useState, useEffect } from 'react';
import { getUnifiedAnalytics, getActivities, getProjects, apiFetch } from '../lib/api';
import type { UnifiedAnalyticsResponse } from '../types/analytics';
import type { CodingActivity } from '../types/activity';
import type { ProjectMetrics } from '../types/projects';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useDashboardSearch } from '../contexts/DashboardSearchContext';
import { MetricCard } from '../components/dashboard/MetricCard';
import { useAuth } from '../contexts/AuthContext';
import { parseISO, format, formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import { 
  ComposedChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';
import { 
  Clock, Flame, Folder, 
  GitBranch, Code2, MonitorPlay, CheckCircle2, Activity, AlertCircle
} from 'lucide-react';

export function DashboardPage() {
  const { user, logout } = useAuth();
  
  // Date Range
  const [dateRangeDays, setDateRangeDays] = useState('30'); // '7', '30', '90'
  
  // Data States
  const [analytics, setAnalytics] = useState<UnifiedAnalyticsResponse['data'] | null>(null);
  const [streak, setStreak] = useState<{ currentStreak: number; longestStreak: number } | null>(null);
  const [activities, setActivities] = useState<CodingActivity[]>([]);
  const [projects, setProjects] = useState<ProjectMetrics[]>([]);
  
  // Integrations States
  const [githubStatus, setGithubStatus] = useState({ connected: false });
  const [leetcodeStatus, setLeetcodeStatus] = useState({ connected: false });
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const pastDate = new Date();
      pastDate.setUTCDate(pastDate.getUTCDate() - parseInt(dateRangeDays));
      const startDate = pastDate.toISOString().split('T')[0];
      const endDate = new Date().toISOString().split('T')[0];

      const [analyticsRes, streakRes, activitiesRes, projectsRes, ghRes, lcRes] = await Promise.all([
        getUnifiedAnalytics({ startDate, endDate }).catch((e: any) => { if (e.status === 401) throw e; return null; }),
        apiFetch('/api/sessions/streak').catch(() => null),
        getActivities({ limit: 5, startDate, endDate }).catch(() => null),
        getProjects({ limit: 3, startDate, endDate }).catch(() => null),
        apiFetch('/api/integrations/github').catch(() => ({ success: true, data: { connected: false } })),
        apiFetch('/api/integrations/leetcode').catch(() => ({ success: true, data: { connected: false } })),
      ]);
      
      if (analyticsRes?.success) setAnalytics(analyticsRes.data);
      if (streakRes?.success) setStreak(streakRes.data);
      if (activitiesRes?.success) setActivities(activitiesRes.data.activities);
      if (projectsRes?.success) setProjects(projectsRes.data.projects);
      
      if (ghRes?.success) setGithubStatus(ghRes.data);
      if (lcRes?.success) setLeetcodeStatus(lcRes.data);
      
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError('Failed to load dashboard data.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [dateRangeDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const getSourceCount = (source: string) => {
    return analytics?.activityBySource.find(s => s.source === source)?.count || 0;
  };

  const lcCount = getSourceCount('LEETCODE');
  const ghCount = getSourceCount('GITHUB');
  const vsCount = getSourceCount('VS_CODE');

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const { searchQuery } = useDashboardSearch();

  const filteredActivities = activities.filter(activity => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return (
      activity.title?.toLowerCase().includes(searchLower) ||
      activity.projectName?.toLowerCase().includes(searchLower) ||
      activity.metadata?.repositoryName?.toLowerCase().includes(searchLower)
    );
  });

  const filteredProjects = projects.filter(project => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return project.projectName.toLowerCase().includes(searchLower);
  });

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-black text-text mb-2 tracking-tight">{getGreeting()}, {user?.displayName?.split(' ')[0] || 'Developer'}! 👋</h1>
          <p className="text-textMuted font-medium text-sm">Your developer intelligence dashboard.</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select 
            value={dateRangeDays}
            onChange={(e) => setDateRangeDays(e.target.value)}
            disabled={loading}
            className="w-full sm:w-auto bg-surface text-text border border-border/50 rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 font-semibold shadow-sm cursor-pointer"
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-3xl text-center mb-8">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchData}
            className="px-6 py-2.5 bg-white border border-red-200 rounded-full hover:bg-red-50 transition-colors text-red-700 text-sm font-semibold shadow-sm"
          >
            Retry
          </button>
        </div>
      ) : loading && !analytics ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
           <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        </div>
      ) : analytics ? (
        <>
          {/* Top Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-8">
            <MetricCard
              title="Coding Time"
              value={analytics.summary.codingTimeSeconds > 0 ? formatDuration(analytics.summary.codingTimeSeconds) : '0m'}
              subtitle="VS Code sessions"
              icon={<Clock size={20} />}
              iconBgColor="bg-surface-blue"
              iconTextColor="text-blue-500"
            />
            <MetricCard
              title="Current Streak"
              value={`${streak?.currentStreak || 0} days`}
              subtitle={streak?.longestStreak ? `Longest: ${streak.longestStreak} days` : 'Keep it up!'}
              icon={<Flame size={20} />}
              iconBgColor="bg-surface-orange"
              iconTextColor="text-orange-500"
            />
            <MetricCard
              title="Activities"
              value={analytics.summary.totalActivities}
              subtitle="Total developer events"
              icon={<Activity size={20} />}
              iconBgColor="bg-surface-lavender"
              iconTextColor="text-purple-500"
            />
            <MetricCard
              title="Problems Solved"
              value={lcCount}
              subtitle="LeetCode"
              icon={<Code2 size={20} />}
              iconBgColor="bg-[#FFA116]/10"
              iconTextColor="text-[#FFA116]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Chart: Activity Trend */}
            <div className="lg:col-span-2 bg-surface rounded-3xl border border-border/50 shadow-sm overflow-hidden flex flex-col h-[350px] md:h-[420px]">
              <div className="px-6 py-5 flex justify-between items-center">
                <h3 className="font-bold text-lg text-text">Activity Trend</h3>
              </div>
              <div className="px-4 pb-6 flex-1 min-h-0 w-full overflow-hidden">
                {analytics.dailyActivity.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={analytics.dailyActivity.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--color-border)" strokeDasharray="4 4" opacity={0.5} />
                      <XAxis dataKey="formattedDate" tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 500 }} axisLine={false} tickLine={false} dy={10} minTickGap={20} />
                      <YAxis yAxisId="left" tickFormatter={(v) => formatDuration(Number(v))} tick={{ fontSize: 11, fill: 'var(--color-textMuted)', fontWeight: 500 }} axisLine={false} tickLine={false} width={80} />
                      
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '16px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        itemStyle={{ fontWeight: 600, fontSize: '13px' }}
                        labelStyle={{ fontWeight: 500, fontSize: '12px', color: 'var(--color-textMuted)', marginBottom: '8px' }}
                        labelFormatter={(l) => `${l}`}
                        formatter={(value: any, name: any) => {
                          if (name === 'codingTimeSeconds') return [formatDuration(Number(value)), 'Coding Time'];
                          return [value, 'Activities'];
                        }}
                        cursor={{ fill: 'var(--color-border)', opacity: 0.4 }}
                      />
                      
                      <Bar yAxisId="left" dataKey="codingTimeSeconds" name="Coding Time" fill="var(--color-primary)" radius={[6, 6, 6, 6]} maxBarSize={32} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-textMuted">
                    <Activity size={40} className="mb-4 opacity-20" />
                    <p className="font-medium text-sm">Start coding to build your activity streak.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Source Overview */}
            <div className="lg:col-span-1 bg-surface rounded-3xl border border-border/50 shadow-sm flex flex-col">
              <div className="px-6 py-5 flex justify-between items-center">
                <h3 className="font-bold text-lg text-text">Sources</h3>
                <Link to="/integrations" className="text-xs text-primary font-bold hover:underline px-3 py-1.5 bg-primary/10 rounded-full">
                  Manage
                </Link>
              </div>
              <div className="px-6 pb-6 flex-1 flex flex-col justify-between gap-3">
                {/* VS Code */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-background hover:bg-surface-blue/30 transition-colors border border-border/30">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-surface-blue text-blue-500 rounded-2xl flex items-center justify-center shadow-sm">
                      <MonitorPlay size={22} />
                    </div>
                    <div>
                      <div className="font-bold text-text">VS Code</div>
                      <div className="text-xs text-textMuted font-medium flex items-center gap-1 mt-0.5">
                        <CheckCircle2 size={12} className="text-emerald-500" /> Connected
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-lg text-text">{vsCount}</div>
                    <div className="text-[10px] uppercase font-bold tracking-wider text-textMuted">events</div>
                  </div>
                </div>

                {/* GitHub */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-background hover:bg-surface-blue/30 transition-colors border border-border/30">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-background border border-border/60 text-text rounded-2xl flex items-center justify-center shadow-sm">
                      <GitBranch size={22} />
                    </div>
                    <div>
                      <div className="font-bold text-text">GitHub</div>
                      {githubStatus.connected ? (
                         <div className="text-xs text-textMuted font-medium flex items-center gap-1 mt-0.5"><CheckCircle2 size={12} className="text-emerald-500" /> Connected</div>
                      ) : (
                         <div className="text-xs text-textMuted font-medium flex items-center gap-1 mt-0.5"><AlertCircle size={12} className="text-orange-500" /> Disconnected</div>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    {githubStatus.connected ? (
                      <>
                        <div className="font-black text-lg text-text">{ghCount}</div>
                        <div className="text-[10px] uppercase font-bold tracking-wider text-textMuted">commits</div>
                      </>
                    ) : (
                      <div className="text-lg font-bold text-textMuted">—</div>
                    )}
                  </div>
                </div>

                {/* LeetCode */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-background hover:bg-surface-orange/30 transition-colors border border-border/30">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-[#FFA116]/10 text-[#FFA116] rounded-2xl flex items-center justify-center shadow-sm">
                      <Code2 size={22} />
                    </div>
                    <div>
                      <div className="font-bold text-text">LeetCode</div>
                      {leetcodeStatus.connected ? (
                         <div className="text-xs text-textMuted font-medium flex items-center gap-1 mt-0.5"><CheckCircle2 size={12} className="text-emerald-500" /> Connected</div>
                      ) : (
                         <div className="text-xs text-textMuted font-medium flex items-center gap-1 mt-0.5"><AlertCircle size={12} className="text-orange-500" /> Disconnected</div>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                     {leetcodeStatus.connected ? (
                      <>
                        <div className="font-black text-lg text-text">{lcCount}</div>
                        <div className="text-[10px] uppercase font-bold tracking-wider text-textMuted">problems</div>
                      </>
                    ) : (
                      <div className="text-lg font-bold text-textMuted">—</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            {/* Recent Activity */}
            <div className="bg-surface rounded-3xl border border-border/50 shadow-sm flex flex-col overflow-hidden">
              <div className="p-6 flex justify-between items-center">
                <h3 className="font-bold text-lg text-text">Recent Activity</h3>
                <Link to="/activity" className="text-xs text-primary font-bold hover:underline px-3 py-1.5 bg-primary/10 rounded-full">View all</Link>
              </div>
              <div className="px-6 pb-6 flex-1">
                {filteredActivities.length > 0 ? (
                  <div className="space-y-4">
                    {filteredActivities.map(activity => (
                      <div key={activity.id} className="flex gap-4 items-center bg-background p-3.5 rounded-2xl border border-border/30 hover:border-border transition-colors">
                         {activity.source === 'GITHUB' ? (
                            <div className="w-10 h-10 rounded-xl bg-background border border-border/60 text-text flex items-center justify-center shrink-0 shadow-sm"><GitBranch size={16} /></div>
                          ) : activity.source === 'LEETCODE' ? (
                            <div className="w-10 h-10 rounded-xl bg-[#FFA116]/10 text-[#FFA116] flex items-center justify-center shrink-0 shadow-sm"><Code2 size={16} /></div>
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-surface-blue text-blue-500 flex items-center justify-center shrink-0 shadow-sm"><MonitorPlay size={16} /></div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-text truncate">
                              {activity.title || activity.projectName || activity.metadata?.repositoryName || 'Activity'}
                            </p>
                            <p className="text-xs font-medium text-textMuted truncate mt-0.5">
                              {activity.source === 'GITHUB' ? 'Commit' : activity.source === 'LEETCODE' ? 'Problem solved' : 'Coding session'}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                             {activity.durationSeconds > 0 && <div className="text-sm font-black text-text mb-0.5">{formatDuration(activity.durationSeconds)}</div>}
                             <div className="text-[10px] font-bold text-textMuted uppercase tracking-wider">{formatDistanceToNow(new Date(activity.startedAt), { addSuffix: true })}</div>
                          </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm font-medium text-textMuted">No recent activity.</div>
                )}
              </div>
            </div>

            {/* Projects Overview */}
            <div className="bg-surface rounded-3xl border border-border/50 shadow-sm flex flex-col overflow-hidden">
              <div className="p-6 flex justify-between items-center">
                <h3 className="font-bold text-lg text-text">Active Projects</h3>
                <Link to="/projects" className="text-xs text-primary font-bold hover:underline px-3 py-1.5 bg-primary/10 rounded-full">View all</Link>
              </div>
              <div className="px-6 pb-6 flex-1">
                 {filteredProjects.length > 0 ? (
                  <div className="space-y-4">
                    {filteredProjects.map(project => (
                      <div key={project.projectKey} className="flex items-center justify-between bg-background p-3.5 rounded-2xl border border-border/30 hover:border-border transition-colors">
                        <div className="flex items-center gap-4 truncate pr-4">
                          <div className="w-10 h-10 rounded-xl bg-surface-lavender text-purple-500 flex items-center justify-center shrink-0 shadow-sm">
                            <Folder size={16} />
                          </div>
                          <div className="truncate">
                            {project.githubUrl ? (
                              <a
                                href={project.githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-sm text-text hover:text-primary transition-colors truncate block"
                              >
                                {project.projectName}
                              </a>
                            ) : (
                              <span className="font-bold text-sm text-text truncate block">{project.projectName}</span>
                            )}
                            <div className="text-[11px] font-bold tracking-wider text-textMuted mt-0.5 uppercase">{project.activityCount} events</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                           {project.codingTimeSeconds > 0 ? (
                             <div className="text-sm font-black text-text bg-background border border-border/50 px-3 py-1.5 rounded-xl">{formatDuration(project.codingTimeSeconds)}</div>
                           ) : (
                             <div className="text-sm font-black text-textMuted">—</div>
                           )}
                        </div>
                      </div>
                    ))}
                  </div>
                 ) : (
                  <div className="h-full flex items-center justify-center text-sm font-medium text-textMuted">No projects tracked.</div>
                 )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </DashboardLayout>
  );
}
