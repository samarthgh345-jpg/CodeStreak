import { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { getProjects } from '../lib/api';
import type { ProjectsResponse } from '../types/projects';
import { formatDuration } from '../utils/format';
import { Folder, Clock, Activity, Search, GitBranch, Code2, Calendar } from 'lucide-react';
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
    if (src === 'GITHUB') return <GitBranch size={14} className="mr-1" />;
    if (src === 'VS_CODE') return <Code2 size={14} className="mr-1" />;
    return <Folder size={14} className="mr-1" />;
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
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-text mb-2">Projects</h2>
        <p className="text-textMuted">See where your development time and activity are going.</p>
      </div>

      <div className="bg-surface border border-border rounded-xl p-4 mb-6 shadow-sm flex flex-col md:flex-row gap-4 justify-between items-end">
        <div className="flex-1 w-full relative">
          <label className="block text-xs font-medium text-textMuted mb-1">Search projects</label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
            <input 
              type="text" 
              value={search}
              onChange={handleSearchChange}
              placeholder="Project name..." 
              className="w-full bg-background border border-border rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text"
            />
          </div>
        </div>
        
        <div className="flex gap-4 w-full md:w-auto">
          <div>
            <label className="block text-xs font-medium text-textMuted mb-1">Source</label>
            <select 
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full md:w-40 bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text"
            >
              <option value="ALL">All Sources</option>
              <option value="VS_CODE">VS Code</option>
              <option value="GITHUB">GitHub</option>
            </select>
          </div>
          
          <div>
            <label className="block text-xs font-medium text-textMuted mb-1">Start Date</label>
            <input 
              type="date" 
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-textMuted mb-1">End Date</label>
            <input 
              type="date" 
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-text"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-surface border border-border rounded-xl p-4 shadow-sm">
          <div className="text-sm text-textMuted mb-1 flex items-center gap-2">
            <Folder size={16} className="text-primary" /> Total Projects
          </div>
          <div className="text-2xl font-bold text-text">{summary.totalProjects}</div>
        </div>
        <div className="bg-surface border border-border rounded-xl p-4 shadow-sm">
          <div className="text-sm text-textMuted mb-1 flex items-center gap-2">
            <Clock size={16} className="text-blue-500" /> Coding Time
          </div>
          <div className="text-2xl font-bold text-text">{formatDuration(summary.codingTime)}</div>
        </div>
        <div className="bg-surface border border-border rounded-xl p-4 shadow-sm">
          <div className="text-sm text-textMuted mb-1 flex items-center gap-2">
            <Activity size={16} className="text-orange-500" /> Activities
          </div>
          <div className="text-2xl font-bold text-text">{summary.activities}</div>
        </div>
        <div className="bg-surface border border-border rounded-xl p-4 shadow-sm">
          <div className="text-sm text-textMuted mb-1 flex items-center gap-2">
            <Calendar size={16} className="text-emerald-500" /> Active Projects
          </div>
          <div className="text-2xl font-bold text-text">{summary.activeProjects}</div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 p-4 rounded-xl border border-red-100 mb-6 flex justify-between items-center">
          <p>{error}</p>
          <button 
            onClick={fetchProjects}
            className="px-4 py-2 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors text-red-700 text-sm font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          <div className="animate-pulse flex flex-col items-center">
            <Folder size={32} className="mb-4 opacity-50" />
            <p>Loading projects intelligence...</p>
          </div>
        </div>
      ) : filteredProjects.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project, idx) => (
            <div key={idx} className="bg-surface border border-border rounded-xl p-5 shadow-sm hover:shadow-md hover:border-primary/30 transition-all group flex flex-col">
              <div className="flex flex-col mb-4">
                <h3 className="font-semibold text-lg text-text mb-2 truncate" title={project.projectName}>
                  {project.projectName}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {project.sources.map(src => (
                    <span key={src} className="px-2 py-1 bg-background border border-border rounded text-xs font-medium flex items-center text-textMuted">
                      {getSourceIcon(src)} {src === 'VS_CODE' ? 'VS Code' : src === 'GITHUB' ? 'GitHub' : src}
                    </span>
                  ))}
                </div>
              </div>
              
              <div className="mt-2 grid grid-cols-2 gap-4 flex-1">
                <div>
                  <div className="text-xs text-textMuted mb-1 flex items-center gap-1"><Clock size={12}/> Coding Time</div>
                  <div className="font-semibold text-text text-sm">
                    {project.codingTimeSeconds > 0 ? formatDuration(project.codingTimeSeconds) : 'Duration unavailable'}
                  </div>
                  {project.sessionCount > 0 && (
                    <div className="text-xs text-textMuted mt-0.5">{project.sessionCount} session{project.sessionCount !== 1 ? 's' : ''}</div>
                  )}
                </div>
                <div>
                  <div className="text-xs text-textMuted mb-1 flex items-center gap-1"><Activity size={12}/> Activity</div>
                  <div className="font-semibold text-text text-sm">
                    {project.activityCount} event{project.activityCount !== 1 ? 's' : ''}
                  </div>
                  {project.githubCommitCount > 0 && (
                    <div className="text-xs text-textMuted mt-0.5">{project.githubCommitCount} commit{project.githubCommitCount !== 1 ? 's' : ''}</div>
                  )}
                </div>
              </div>
              
              <div className="mt-4 flex flex-wrap gap-2 mb-2">
                {project.languages.slice(0, 3).map(lang => (
                  <span key={lang} className="px-2 py-0.5 bg-blue-50/50 text-blue-600 border border-blue-100/50 rounded-full text-[11px] font-medium">
                    {lang}
                  </span>
                ))}
                {project.languages.length > 3 && (
                  <span className="px-2 py-0.5 bg-gray-50 text-gray-500 border border-gray-100 rounded-full text-[11px] font-medium">
                    +{project.languages.length - 3}
                  </span>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-border flex justify-between items-center text-sm text-textMuted">
                <span className="flex items-center gap-1">
                  <Calendar size={14} /> 
                  {project.lastActivityDate ? `Active ${format(new Date(project.lastActivityDate), 'MMM d, yyyy')}` : 'No activity'}
                </span>
                {project.githubUrl && (
                  <a
                    href={project.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group-hover:text-primary transition-colors cursor-pointer flex items-center gap-1 font-medium"
                  >
                    Open on GitHub ↗
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-surface border border-dashed border-border rounded-xl p-12 text-center shadow-sm">
          <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center mx-auto mb-4 text-textMuted">
            <Folder size={24} />
          </div>
          <h3 className="text-lg font-semibold text-text mb-2">
            {search ? 'No projects match your search.' : source === 'GITHUB' ? 'No GitHub project activity in this period.' : source === 'VS_CODE' ? 'No VS Code coding activity in this period.' : 'No projects yet.'}
          </h3>
          <p className="text-textMuted max-w-md mx-auto">
            {search ? 'Try adjusting your search query or date range.' : 'Start coding or connect your repositories to see your project intelligence here.'}
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}
