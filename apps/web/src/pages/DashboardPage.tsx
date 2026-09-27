import { useState, useEffect } from 'react';
import { getUnifiedAnalytics, getActivities, getProjects, apiFetch } from '../lib/api';
import type { UnifiedAnalyticsResponse } from '../types/analytics';
import type { CodingActivity } from '../types/activity';
import type { ProjectMetrics } from '../types/projects';
import { formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { parseISO, format, formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import { 
  ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend 
} from 'recharts';
import { 
  Clock, Flame, Folder, Target, BarChart2, 
  GitBranch, Code2, MonitorPlay, CheckCircle2, ChevronRight, Activity, AlertCircle, PlayCircle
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

  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-text mb-2">Good to see you, {user?.displayName?.split(' ')[0] || 'Developer'}! 👋</h1>
          <p className="text-textMuted">Track. Build. Improve.</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="text-sm font-medium text-textMuted">{today}</div>
          <select 
            value={dateRangeDays}
            onChange={(e) => setDateRangeDays(e.target.value)}
            disabled={loading}
            className="bg-surface text-text border border-border rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-primary disabled:opacity-50 shadow-sm font-medium"
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-xl text-center mb-8">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchData}
            className="px-4 py-2 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors text-red-700 text-sm font-medium shadow-sm"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-surface rounded-xl p-5 border border-border shadow-sm flex flex-col hover:shadow-md transition-shadow relative overflow-hidden group">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-textMuted">
                  <div className="p-2 bg-blue-100 rounded-lg text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"><Clock size={16} /></div>
                  <span className="text-sm font-medium">Coding Time</span>
                </div>
              </div>
              <div className="text-3xl font-bold text-text mb-1 tracking-tight">
                {analytics.summary.codingTimeSeconds > 0 ? formatDuration(analytics.summary.codingTimeSeconds) : '0m'}
              </div>
              <div className="text-xs text-textMuted font-medium mt-auto">VS Code sessions</div>
            </div>

            <div className="bg-surface rounded-xl p-5 border border-border shadow-sm flex flex-col hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-textMuted">
                  <div className="p-2 bg-orange-100 rounded-lg text-orange-600 dark:bg-orange-900/30 dark:text-orange-400"><Flame size={16} /></div>
                  <span className="text-sm font-medium">Current Streak</span>
                </div>
              </div>
              <div className="text-3xl font-bold text-text mb-1 tracking-tight">{streak?.currentStreak || 0} days</div>
              <div className="text-xs text-textMuted font-medium mt-auto">
                {streak?.longestStreak ? `Longest: ${streak.longestStreak} days` : 'Keep it up!'}
              </div>
            </div>

            <div className="bg-surface rounded-xl p-5 border border-border shadow-sm flex flex-col hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-textMuted">
                  <div className="p-2 bg-purple-100 rounded-lg text-purple-600 dark:bg-purple-900/30 dark:text-purple-400"><Activity size={16} /></div>
                  <span className="text-sm font-medium">Activities</span>
                </div>
              </div>
              <div className="text-3xl font-bold text-text mb-1 tracking-tight">{analytics.summary.totalActivities}</div>
              <div className="text-xs text-textMuted font-medium mt-auto">Total developer events</div>
            </div>

            <div className="bg-surface rounded-xl p-5 border border-border shadow-sm flex flex-col hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-textMuted">
                  <div className="p-2 bg-[#FFA116]/10 rounded-lg text-[#FFA116]"><Code2 size={16} /></div>
                  <span className="text-sm font-medium">Problems Solved</span>
                </div>
              </div>
              <div className="text-3xl font-bold text-text mb-1 tracking-tight">{lcCount}</div>
              <div className="text-xs text-textMuted font-medium mt-auto">LeetCode</div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-8">
            {/* Chart: Activity Trend */}
            <div className="xl:col-span-2 bg-surface rounded-xl border border-border shadow-sm overflow-hidden flex flex-col h-[400px]">
              <div className="p-5 border-b border-border flex justify-between items-center bg-background/30">
                <h3 className="font-semibold text-lg flex items-center gap-2 text-text">
                  <BarChart2 size={18} className="text-primary"/> Coding Activity Trend
                </h3>
              </div>
              <div className="p-5 flex-1 min-h-0">
                {analytics.dailyActivity.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={analytics.dailyActivity.map(d => ({ ...d, formattedDate: format(parseISO(d.date), 'MMM d') }))} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                      <XAxis dataKey="formattedDate" tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} dy={10} />
                      <YAxis yAxisId="left" tickFormatter={(v) => formatDuration(Number(v))} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} width={80} />
                      <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--color-textMuted)' }} axisLine={false} tickLine={false} width={40} />
                      
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        labelFormatter={(l) => `Date: ${l}`}
                        formatter={(value: any, name: any) => {
                          if (name === 'codingTimeSeconds') return [formatDuration(Number(value)), 'Coding Time'];
                          if (name === 'totalActivities') return [value, 'Activity Count'];
                          return [value, String(name)];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                      
                      <Bar yAxisId="left" dataKey="codingTimeSeconds" name="Coding Time" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                      <Line yAxisId="right" type="monotone" dataKey="totalActivities" name="Activity Count" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-textMuted">
                    <Activity size={48} className="mb-4 opacity-20" />
                    <p>Start coding to build your first activity streak.</p>
                    <Link to="/integrations" className="mt-4 text-primary hover:underline font-medium text-sm">Open Integrations</Link>
                  </div>
                )}
              </div>
            </div>

            {/* Source Overview & Connections */}
            <div className="xl:col-span-1 flex flex-col gap-6">
              <div className="bg-surface rounded-xl border border-border shadow-sm overflow-hidden flex-1 flex flex-col">
                <div className="p-5 border-b border-border flex justify-between items-center bg-background/30">
                  <h3 className="font-semibold text-lg text-text">Source Overview</h3>
                  <Link to="/integrations" className="text-xs text-primary hover:underline font-medium flex items-center">
                    Manage <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-center gap-4">
                  {/* VS Code */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/50 hover:border-primary/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-lg flex items-center justify-center"><MonitorPlay size={20} /></div>
                      <div>
                        <div className="font-semibold text-text text-sm">VS Code</div>
                        <div className="text-xs text-textMuted flex items-center gap-1">
                          <CheckCircle2 size={12} className="text-emerald-500" /> Connected
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-text">{vsCount}</div>
                      <div className="text-xs text-textMuted">activities</div>
                    </div>
                  </div>

                  {/* GitHub */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/50 hover:border-primary/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-gray-100 text-gray-700 rounded-lg flex items-center justify-center"><GitBranch size={20} /></div>
                      <div>
                        <div className="font-semibold text-text text-sm">GitHub</div>
                        {githubStatus.connected ? (
                           <div className="text-xs text-textMuted flex items-center gap-1"><CheckCircle2 size={12} className="text-emerald-500" /> Connected</div>
                        ) : (
                           <div className="text-xs text-textMuted flex items-center gap-1"><AlertCircle size={12} className="text-orange-500" /> Not connected</div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      {githubStatus.connected ? (
                        <>
                          <div className="font-bold text-text">{ghCount}</div>
                          <div className="text-xs text-textMuted">commits</div>
                        </>
                      ) : (
                        <div className="text-sm font-medium text-textMuted">—</div>
                      )}
                    </div>
                  </div>

                  {/* LeetCode */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/50 hover:border-primary/30 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#FFA116]/10 text-[#FFA116] rounded-lg flex items-center justify-center"><Code2 size={20} /></div>
                      <div>
                        <div className="font-semibold text-text text-sm">LeetCode</div>
                        {leetcodeStatus.connected ? (
                           <div className="text-xs text-textMuted flex items-center gap-1"><CheckCircle2 size={12} className="text-emerald-500" /> Connected</div>
                        ) : (
                           <div className="text-xs text-textMuted flex items-center gap-1"><AlertCircle size={12} className="text-orange-500" /> Not connected</div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                       {leetcodeStatus.connected ? (
                        <>
                          <div className="font-bold text-text">{lcCount}</div>
                          <div className="text-xs text-textMuted">problems</div>
                        </>
                      ) : (
                        <div className="text-sm font-medium text-textMuted">—</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Recent Activity */}
            <div className="bg-surface rounded-xl border border-border shadow-sm flex flex-col">
              <div className="p-4 border-b border-border flex justify-between items-center bg-background/30">
                <h3 className="font-semibold text-text text-sm uppercase tracking-wider">Recent Activity</h3>
                <Link to="/activity" className="text-xs text-primary hover:underline font-medium">View all</Link>
              </div>
              <div className="p-4 flex-1">
                {activities.length > 0 ? (
                  <div className="space-y-4">
                    {activities.map(activity => (
                      <div key={activity.id} className="flex gap-3 items-start">
                         {activity.source === 'GITHUB' ? (
                            <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center shrink-0 mt-0.5"><GitBranch size={14} /></div>
                          ) : activity.source === 'LEETCODE' ? (
                            <div className="w-8 h-8 rounded-full bg-[#FFA116]/10 text-[#FFA116] flex items-center justify-center shrink-0 mt-0.5"><Code2 size={14} /></div>
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5"><MonitorPlay size={14} /></div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-text truncate">
                              {activity.source === 'GITHUB' ? 'Commit' : activity.source === 'LEETCODE' ? 'Problem solved' : 'Coding session'}
                            </p>
                            <p className="text-xs text-textMuted truncate">
                              {activity.title || activity.projectName || activity.metadata?.repositoryName || 'Activity'}
                            </p>
                          </div>
                          <div className="text-xs font-medium text-textMuted shrink-0 text-right">
                             {formatDistanceToNow(new Date(activity.startedAt), { addSuffix: true })}
                             {activity.durationSeconds > 0 && <div className="text-primary">{formatDuration(activity.durationSeconds)}</div>}
                          </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-textMuted">No recent activity.</div>
                )}
              </div>
            </div>

            {/* Projects Overview */}
            <div className="bg-surface rounded-xl border border-border shadow-sm flex flex-col">
              <div className="p-4 border-b border-border flex justify-between items-center bg-background/30">
                <h3 className="font-semibold text-text text-sm uppercase tracking-wider">Active Projects</h3>
                <Link to="/projects" className="text-xs text-primary hover:underline font-medium">View all</Link>
              </div>
              <div className="p-4 flex-1">
                 {projects.length > 0 ? (
                  <div className="space-y-4">
                    {projects.map(project => (
                      <div key={project.projectKey} className="flex items-center justify-between p-2 hover:bg-background/50 rounded-lg transition-colors -mx-2">
                        <div className="flex items-center gap-3 truncate pr-4">
                          <Folder size={16} className="text-purple-500 shrink-0" />
                          {project.githubUrl ? (
                            <a
                              href={project.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-sm text-primary hover:underline truncate flex items-center gap-1"
                            >
                              {project.projectName} ↗
                            </a>
                          ) : (
                            <span className="font-medium text-sm text-text truncate">{project.projectName}</span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                           {project.codingTimeSeconds > 0 && <div className="text-sm font-bold text-text">{formatDuration(project.codingTimeSeconds)}</div>}
                           <div className="text-xs text-textMuted">{project.activityCount} activities</div>
                        </div>
                      </div>
                    ))}
                  </div>
                 ) : (
                  <div className="h-full flex items-center justify-center text-sm text-textMuted">No projects tracked.</div>
                 )}
              </div>
            </div>

            {/* Insights & Languages */}
            <div className="bg-surface rounded-xl border border-border shadow-sm flex flex-col">
              <div className="p-4 border-b border-border bg-background/30">
                <h3 className="font-semibold text-text text-sm uppercase tracking-wider">Insights</h3>
              </div>
              <div className="p-4 flex-1 flex flex-col gap-4">
                <div className="bg-background/50 p-3 rounded-lg border border-border flex items-start gap-3">
                  <PlayCircle size={18} className="text-emerald-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs text-textMuted font-medium uppercase tracking-wider mb-1">Most Active Day</div>
                    <div className="text-sm font-bold text-text">
                      {analytics.highlights.mostActiveDay ? analytics.highlights.mostActiveDay.date : 'None'}
                    </div>
                  </div>
                </div>

                <div className="bg-background/50 p-3 rounded-lg border border-border flex items-start gap-3">
                  <Target size={18} className="text-blue-500 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-xs text-textMuted font-medium uppercase tracking-wider mb-1">Top Language</div>
                    <div className="text-sm font-bold text-text">
                       {analytics.highlights.topLanguage ? analytics.highlights.topLanguage.language : 'None'}
                    </div>
                  </div>
                </div>

                <div className="mt-2">
                  <h4 className="text-xs font-semibold text-textMuted uppercase mb-2">Languages</h4>
                  <div className="flex flex-wrap gap-2">
                    {analytics.activityByLanguage.length > 0 ? (
                      analytics.activityByLanguage.slice(0, 6).map(lang => (
                        <span key={lang.language} className="px-2 py-1 bg-background border border-border rounded-md text-xs font-medium text-text">
                          {lang.language}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-textMuted">No languages detected.</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </DashboardLayout>
  );
}
