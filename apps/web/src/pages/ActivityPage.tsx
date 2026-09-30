import { useState, useEffect } from 'react';
import { getActivities } from '../lib/api';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import type { ActivityResponse, CodingActivity } from '../types/activity';
import { MonitorPlay, GitBranch, Code2, Clock, Calendar, SearchX, Filter } from 'lucide-react';

export function ActivityPage() {
  const { logout } = useAuth();
  const [data, setData] = useState<ActivityResponse['data'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Filters
  const [page, setPage] = useState(1);
  const [source, setSource] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  
  const limit = 20;

  const fetchUnifiedActivities = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getActivities({ page, limit, source, startDate, endDate });
      if (res.success) {
        setData(res.data);
      } else {
        setError('Unable to load your coding activities.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError(err.data?.error?.message || 'Unable to load your coding activities.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnifiedActivities();
  }, [page, source, startDate, endDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePrevious = () => {
    if (page > 1) {
      setPage(p => p - 1);
    }
  };

  const handleNext = () => {
    if (data && page < data.pagination.totalPages) {
      setPage(p => p + 1);
    }
  };

  const handleFilterChange = (setter: any, value: any) => {
    setter(value);
    setPage(1); // reset to page 1 on filter change
  };

  const getSourceIcon = (sourceType: string) => {
    switch (sourceType) {
      case 'VS_CODE': return <MonitorPlay size={20} />;
      case 'GITHUB': return <GitBranch size={20} />;
      case 'LEETCODE': return <Code2 size={20} />;
      default: return <Clock size={20} />;
    }
  };

  const getSourceIconClass = (sourceType: string) => {
    switch (sourceType) {
      case 'VS_CODE': return 'bg-surface-blue text-blue-500';
      case 'GITHUB': return 'bg-background border border-border/60 text-text';
      case 'LEETCODE': return 'bg-[#FFA116]/10 text-[#FFA116]';
      default: return 'bg-background border border-border/60 text-textMuted';
    }
  };

  const getSourceLabel = (sourceType: string) => {
    switch (sourceType) {
      case 'VS_CODE': return 'VS Code';
      case 'GITHUB': return 'GitHub';
      case 'LEETCODE': return 'LeetCode';
      default: return sourceType;
    }
  };

  const formatActivityType = (type: string) => {
    if (type === 'CODING_SESSION') return 'Coding Session';
    if (type === 'COMMIT') return 'Commit';
    if (type === 'PROBLEM_SOLVED') return 'Problem Solved';
    return type;
  };

  const formatDuration = (seconds: number) => {
    if (!seconds) return '';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return (
    <DashboardLayout>
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-text mb-2 tracking-tight">Timeline</h1>
          <p className="text-textMuted font-medium text-sm">
            A comprehensive feed of your developer activity.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-surface p-1.5 rounded-2xl border border-border/50 shadow-sm overflow-x-auto w-full md:w-auto">
            <div className="flex items-center gap-2 pl-3 pr-2 text-textMuted shrink-0">
              <Filter size={16} />
              <span className="text-xs font-bold uppercase tracking-wider">Source</span>
            </div>
            {['ALL', 'VS_CODE', 'GITHUB', 'LEETCODE'].map(src => (
              <button
                key={src}
                onClick={() => handleFilterChange(setSource, src)}
                className={`px-4 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  source === src 
                    ? 'bg-primary text-white shadow-sm' 
                    : 'text-textMuted hover:bg-background'
                }`}
              >
                {src === 'ALL' ? 'All' : getSourceLabel(src)}
              </button>
            ))}
          </div>
          
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-36">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input 
                type="date" 
                className="w-full bg-surface border border-border/50 text-sm font-medium rounded-2xl pl-9 pr-3 py-2.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 shadow-sm"
                value={startDate}
                onChange={(e) => handleFilterChange(setStartDate, e.target.value)}
                placeholder="Start Date"
              />
            </div>
            
            <div className="text-textMuted font-medium text-sm">—</div>
            
            <div className="relative flex-1 md:w-36">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted" />
              <input 
                type="date" 
                className="w-full bg-surface border border-border/50 text-sm font-medium rounded-2xl pl-9 pr-3 py-2.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 shadow-sm"
                value={endDate}
                onChange={(e) => handleFilterChange(setEndDate, e.target.value)}
                placeholder="End Date"
              />
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-3xl text-center">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchUnifiedActivities}
            className="px-6 py-2.5 bg-white border border-red-200 rounded-full hover:bg-red-50 transition-colors text-red-700 text-sm font-semibold shadow-sm"
          >
            Retry
          </button>
        </div>
      ) : loading && (!data || data.activities.length === 0) ? (
        <div className="flex flex-col items-center justify-center py-20 text-textMuted">
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4"></div>
          <span className="font-medium">Loading timeline...</span>
        </div>
      ) : data?.activities.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 bg-surface border border-border/50 rounded-3xl shadow-sm">
          <div className="w-20 h-20 bg-background rounded-full flex items-center justify-center mb-6 border border-border text-textMuted shadow-sm">
            <SearchX size={32} />
          </div>
          <h3 className="text-xl font-bold text-text mb-2">No activity found</h3>
          <p className="text-textMuted text-sm font-medium">
            {source !== 'ALL' || startDate || endDate 
              ? 'No activity matches your current filters.' 
              : "You haven't recorded any activity yet."}
          </p>
          {(source !== 'ALL' || startDate || endDate) && (
            <button 
              onClick={() => { setSource('ALL'); setStartDate(''); setEndDate(''); setPage(1); }}
              className="mt-6 px-6 py-2.5 bg-primary/10 text-primary rounded-full text-sm font-bold hover:bg-primary/20 transition-colors"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : data ? (
        <div className="space-y-6">
          <div className="bg-surface border border-border/50 rounded-3xl overflow-hidden shadow-sm">
            <div className="divide-y divide-border/50">
              {data.activities.map((act: CodingActivity) => (
                <div key={act.id || act._id} className="p-5 hover:bg-background/50 transition-colors flex items-center justify-between group">
                  <div className="flex items-center gap-5">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${getSourceIconClass(act.source)}`}>
                      {getSourceIcon(act.source)}
                    </div>
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        {act.source === 'GITHUB' && act.metadata?.githubUrl && act.metadata.githubUrl.startsWith('https://github.com/') ? (
                          <a href={act.metadata.githubUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-text hover:text-primary transition-colors text-base flex items-center gap-1">
                            {act.title || act.projectName || 'Untitled'}
                          </a>
                        ) : act.source === 'LEETCODE' && act.metadata?.titleSlug ? (
                          <a href={`https://leetcode.com/problems/${act.metadata.titleSlug}/`} target="_blank" rel="noopener noreferrer" className="font-bold text-text hover:text-primary transition-colors text-base flex items-center gap-1">
                            {act.title || 'Untitled'}
                          </a>
                        ) : (
                          <span className="font-bold text-text text-base">{act.title || act.projectName || 'Untitled'}</span>
                        )}
                        <span className="px-2.5 py-1 rounded-lg bg-background border border-border/60 text-[10px] uppercase tracking-wider text-textMuted font-bold">
                          {formatActivityType(act.activityType)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-textMuted font-medium">
                        <span className="text-text font-semibold">
                          {getSourceLabel(act.source)}
                        </span>
                        {act.projectName && act.title && (
                          <>
                            <span className="opacity-50">•</span>
                            <span className="max-w-[150px] sm:max-w-[300px] truncate">{act.projectName}</span>
                          </>
                        )}
                        <span className="opacity-50">•</span>
                        <span>
                          {new Date(act.startedAt).toLocaleDateString(undefined, { 
                            day: 'numeric', month: 'short', year: 'numeric',
                            hour: '2-digit', minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  {act.durationSeconds > 0 && (
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-text bg-background border border-border/60 px-4 py-2 rounded-xl shadow-sm">
                        {formatDuration(act.durationSeconds)}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          
          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between bg-surface border border-border/50 p-5 rounded-3xl shadow-sm">
              <span className="text-sm text-textMuted font-bold">
                Page {data.pagination.page} <span className="opacity-50 mx-1">/</span> {data.pagination.totalPages} 
                <span className="opacity-50 ml-2 font-medium">({data.pagination.total} total)</span>
              </span>
              <div className="flex gap-3">
                <button
                  onClick={handlePrevious}
                  disabled={page <= 1 || loading}
                  className="px-5 py-2.5 bg-background border border-border/60 rounded-full text-sm font-bold hover:bg-border/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm text-text"
                >
                  Previous
                </button>
                <button
                  onClick={handleNext}
                  disabled={page >= data.pagination.totalPages || loading}
                  className="px-5 py-2.5 bg-text text-background rounded-full text-sm font-bold hover:bg-text/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </DashboardLayout>
  );
}
