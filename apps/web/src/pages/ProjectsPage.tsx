import { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { MetricCard } from '../components/dashboard/MetricCard';
import { getProjects } from '../lib/api';
import type { ProjectsResponse } from '../types/projects';
import { formatDuration } from '../utils/format';
import { Folder, Clock, Activity, Search, GitBranch, Code2, Calendar, Filter } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { format, subDays } from 'date-fns';

export function ProjectsPage() {
  const { logout } = useAuth();
  const [data, setData] = useState<ProjectsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [source, setSource] = useState('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState(format(subDays(new Date(), 30), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getProjects({ source, startDate, endDate });
      if (res.success) {
        setData(res.data);
      } else {
        setError(res.error?.message || 'Unable to load projects.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError(err.data?.error?.message || 'Unable to load projects.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchProjects();
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [source, startDate, endDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
  };

  const getSourceIcon = (src: string) => {
    if (src === 'GITHUB') return <GitBranch size={16} className="mr-1.5" />;
    if (src === 'VS_CODE') return <Code2 size={16} className="mr-1.5" />;
    return <Folder size={16} className="mr-1.5" />;
  };

  const filteredProjects = data?.projects.filter(p => {
    if (!search.trim()) return true;
    const query = search.toLowerCase();
    return (
      p.projectName.toLowerCase().includes(query) ||
      (p.githubUrl && p.githubUrl.toLowerCase().includes(query)) ||
      (p.languages && p.languages.some(lang => lang.toLowerCase().includes(query)))
    );
  }) || [];

  const calculateSummary = () => {
    if (!filteredProjects.length) return { totalProjects: 0, codingTime: 0, activities: 0, activeProjects: 0 };
    return filteredProjects.reduce((acc, p) => ({
      totalProjects: acc.totalProjects + 1,
      codingTime: acc.codingTime + p.codingTimeSeconds,
      activities: acc.activities + p.activityCount,
      activeProjects: acc.activeProjects + (p.lastActivityDate ? 1 : 0),
    }), { totalProjects: 0, codingTime: 0, activities: 0, activeProjects: 0 });
  };

  const summary = calculateSummary();

  return (
    <DashboardLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-black text-text mb-2 tracking-tight">Projects</h1>
        <p className="text-textMuted font-medium text-sm">See where your development time and activity are going.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-8">
        <MetricCard
          title="Total Projects"
          value={summary.totalProjects}
          subtitle="Tracked in period"
          icon={<Folder size={20} />}
          iconBgColor="bg-surface-lavender"
          iconTextColor="text-purple-500"
        />
        <MetricCard
          title="Coding Time"
          value={formatDuration(summary.codingTime)}
          subtitle="Total session duration"
          icon={<Clock size={20} />}
          iconBgColor="bg-surface-blue"
          iconTextColor="text-blue-500"
        />
        <MetricCard
          title="Activities"
          value={summary.activities}
          subtitle="Commits & events"
          icon={<Activity size={20} />}
          iconBgColor="bg-surface-orange"
          iconTextColor="text-orange-500"
        />
        <MetricCard
          title="Active Projects"
          value={summary.activeProjects}
          subtitle="With recent activity"
          icon={<Calendar size={20} />}
          iconBgColor="bg-primary/10"
          iconTextColor="text-primary"
        />
      </div>

      <div className="bg-surface border border-border/50 rounded-3xl p-5 mb-8 shadow-sm flex flex-col xl:flex-row gap-5 justify-between items-center">
        <div className="w-full xl:flex-1 relative">
          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-textMuted" />
            <input 
              type="text" 
              value={search}
              onChange={handleSearchChange}
              placeholder="Search project name..." 
              className="w-full bg-background border border-border/60 rounded-2xl pl-12 pr-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/50 text-text shadow-sm"
            />
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
          <div className="flex items-center gap-2 bg-background p-1.5 rounded-2xl border border-border/50 shadow-sm overflow-x-auto">
            <div className="flex items-center gap-2 pl-3 pr-2 text-textMuted shrink-0">
              <Filter size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Source</span>
            </div>
            {['ALL', 'VS_CODE', 'GITHUB'].map(src => (
              <button
                key={src}
                onClick={() => setSource(src)}
                className={`px-4 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  source === src 
                    ? 'bg-primary text-white shadow-sm' 
                    : 'text-textMuted hover:bg-surface'
                }`}
              >
                {src === 'ALL' ? 'All' : src === 'VS_CODE' ? 'VS Code' : 'GitHub'}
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
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 p-6 rounded-3xl text-center mb-8">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchProjects}
            className="px-6 py-2.5 bg-white border border-red-200 rounded-full hover:bg-red-50 transition-colors text-red-700 text-sm font-semibold shadow-sm"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          <div className="animate-pulse flex flex-col items-center">
            <Folder size={40} className="mb-4 opacity-20" />
            <span className="font-medium">Loading projects intelligence...</span>
          </div>
        </div>
      ) : filteredProjects.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredProjects.map((project, idx) => (
            <div key={idx} className="bg-surface border border-border/50 rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-border transition-all group flex flex-col">
              <div className="flex flex-col mb-5">
                <h3 className="font-black text-xl text-text mb-3 truncate" title={project.projectName}>
                  {project.projectName}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {project.sources.map(src => (
                    <span key={src} className="px-2.5 py-1.5 bg-background border border-border/60 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center text-textMuted">
                      {getSourceIcon(src)} {src === 'VS_CODE' ? 'VS Code' : src === 'GITHUB' ? 'GitHub' : src}
                    </span>
                  ))}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 flex-1 mb-5">
                <div className="bg-background border border-border/40 rounded-2xl p-3">
                  <div className="text-xs text-textMuted font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5"><Clock size={12}/> Coding Time</div>
                  <div className="font-black text-text text-base">
                    {project.codingTimeSeconds > 0 ? formatDuration(project.codingTimeSeconds) : '—'}
                  </div>
                  {project.sessionCount > 0 && (
                    <div className="text-[10px] font-bold text-textMuted mt-1 uppercase tracking-wider">{project.sessionCount} session{project.sessionCount !== 1 ? 's' : ''}</div>
                  )}
                </div>
                <div className="bg-background border border-border/40 rounded-2xl p-3">
                  <div className="text-xs text-textMuted font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5"><Activity size={12}/> Activity</div>
                  <div className="font-black text-text text-base">
                    {project.activityCount} event{project.activityCount !== 1 ? 's' : ''}
                  </div>
                  {project.githubCommitCount > 0 && (
                    <div className="text-[10px] font-bold text-textMuted mt-1 uppercase tracking-wider">{project.githubCommitCount} commit{project.githubCommitCount !== 1 ? 's' : ''}</div>
                  )}
                </div>
              </div>
              
              <div className="flex flex-wrap gap-2 mb-4">
                {project.languages.slice(0, 3).map(lang => (
                  <span key={lang} className="px-3 py-1 bg-surface-blue/50 text-blue-600 border border-blue-200/50 rounded-full text-xs font-bold">
                    {lang}
                  </span>
                ))}
                {project.languages.length > 3 && (
                  <span className="px-3 py-1 bg-background text-textMuted border border-border/60 rounded-full text-xs font-bold">
                    +{project.languages.length - 3}
                  </span>
                )}
              </div>

              <div className="mt-auto pt-4 border-t border-border/50 flex justify-between items-center text-sm text-textMuted font-medium">
                <span className="flex items-center gap-1.5">
                  <Calendar size={14} /> 
                  {project.lastActivityDate ? `Active ${format(new Date(project.lastActivityDate), 'MMM d')}` : 'No activity'}
                </span>
                {project.githubUrl && (
                  <a
                    href={project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-text hover:text-primary transition-colors flex items-center gap-1"
                  >
                    GitHub ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-surface border border-border/50 rounded-3xl p-16 text-center shadow-sm">
          <div className="w-20 h-20 bg-background rounded-full flex items-center justify-center mx-auto mb-6 text-textMuted border border-border shadow-sm">
            <Folder size={32} />
          </div>
          <h3 className="text-xl font-bold text-text mb-3">
            {search ? 'No projects match your search.' : source === 'GITHUB' ? 'No GitHub project activity in this period.' : source === 'VS_CODE' ? 'No VS Code coding activity in this period.' : 'No projects yet.'}
          </h3>
          <p className="text-textMuted font-medium max-w-md mx-auto">
            {search ? 'Try adjusting your search query or date range.' : 'Start coding or connect your repositories to see your project intelligence here.'}
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}
