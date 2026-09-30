import { useState, useEffect } from 'react';
import { getActivities } from '../lib/api';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import type { ActivityResponse, CodingActivity } from '../types/activity';
import { MonitorPlay, GitBranch, Code2, Clock, Calendar, SearchX } from 'lucide-react';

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
      case 'VS_CODE': return <MonitorPlay size={18} className="text-blue-500" />;
      case 'GITHUB': return <GitBranch size={18} className="text-gray-700" />;
      case 'LEETCODE': return <Code2 size={18} className="text-[#FFA116]" />;
      default: return <Clock size={18} className="text-gray-500" />;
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
      <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text mb-2">Unified Activity</h2>
          <p className="text-textMuted text-sm">
            A comprehensive timeline of your developer activity across all connected platforms.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col">
            <label className="text-xs text-textMuted mb-1">Source</label>
            <select 
              className="bg-background border border-border text-sm rounded-md px-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
              value={source}
              onChange={(e) => handleFilterChange(setSource, e.target.value)}
            >
              <option value="ALL">All Sources</option>
              <option value="VS_CODE">VS Code</option>
              <option value="GITHUB">GitHub</option>
              <option value="LEETCODE">LeetCode</option>
            </select>
          </div>
          
          <div className="flex flex-col">
            <label className="text-xs text-textMuted mb-1">Start Date</label>
            <div className="relative">
              <Calendar size={14} className="absolute left-2.5 top-2 text-textMuted" />
              <input 
                type="date" 
                className="bg-background border border-border text-sm rounded-md pl-8 pr-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                value={startDate}
                onChange={(e) => handleFilterChange(setStartDate, e.target.value)}
              />
            </div>
          </div>
          
          <div className="flex flex-col">
            <label className="text-xs text-textMuted mb-1">End Date</label>
            <div className="relative">
              <Calendar size={14} className="absolute left-2.5 top-2 text-textMuted" />
              <input 
                type="date" 
                className="bg-background border border-border text-sm rounded-md pl-8 pr-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                value={endDate}
                onChange={(e) => handleFilterChange(setEndDate, e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-100 p-6 rounded-xl text-center">
          <p className="text-red-600 mb-4 font-medium">{error}</p>
          <button 
            onClick={fetchUnifiedActivities}
            className="px-4 py-2 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors text-red-700 text-sm font-medium shadow-sm"
          >
            Retry
          </button>
        </div>
      ) : loading && (!data || data.activities.length === 0) ? (
        <div className="flex flex-col items-center justify-center py-20 text-textMuted">
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4"></div>
          Loading timeline...
        </div>
      ) : data?.activities.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-surface border border-border rounded-xl">
          <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center mb-4 border border-border text-textMuted">
            <SearchX size={28} />
          </div>
          <h3 className="text-lg font-bold text-text mb-1">No activity found</h3>
          <p className="text-textMuted text-sm">
            {source !== 'ALL' || startDate || endDate 
              ? 'No activity matching your filters.' 
              : "You haven't recorded any activity yet."}
          </p>
          {(source !== 'ALL' || startDate || endDate) && (
            <button 
              onClick={() => { setSource('ALL'); setStartDate(''); setEndDate(''); setPage(1); }}
              className="mt-4 text-sm text-primary font-medium hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : data ? (
        <div className="space-y-4">
          <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
            <div className="divide-y divide-border">
              {data.activities.map((act: CodingActivity) => (
                <div key={act.id || act._id} className="p-4 hover:bg-background/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-background border border-border flex items-center justify-center shadow-sm">
                      {getSourceIcon(act.source)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {act.source === 'GITHUB' && act.metadata?.githubUrl && act.metadata.githubUrl.startsWith('https://github.com/') ? (
                          <a href={act.metadata.githubUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline flex items-center gap-1">
                            {act.title || act.projectName || 'Untitled'} ↗
                          </a>
                        ) : act.source === 'LEETCODE' && act.metadata?.titleSlug ? (
                          <a href={`https://leetcode.com/problems/${act.metadata.titleSlug}/`} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline flex items-center gap-1">
                            {act.title || 'Untitled'} ↗
                          </a>
                        ) : (
                          <span className="font-bold text-text">{act.title || act.projectName || 'Untitled'}</span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-background border border-border text-xs text-textMuted font-medium">
                          {formatActivityType(act.activityType)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-textMuted">
                        <span className="flex items-center gap-1 font-medium">
                          {getSourceLabel(act.source)}
                        </span>
                        {act.projectName && act.title && (
                          <span className="flex items-center gap-1">
                            &bull; {act.projectName}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          &bull; {new Date(act.startedAt).toLocaleDateString(undefined, { 
                            day: 'numeric', month: 'short', year: 'numeric',
                            hour: '2-digit', minute: '2-digit'
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  {act.durationSeconds > 0 && (
                    <div className="text-right">
                      <div className="text-sm font-bold text-text bg-background border border-border px-3 py-1 rounded-lg">
                        {formatDuration(act.durationSeconds)}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          
          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 bg-surface border border-border p-4 rounded-xl shadow-sm">
              <span className="text-sm text-textMuted font-medium">
                Page {data.pagination.page} of {data.pagination.totalPages} <span className="opacity-50">({data.pagination.total} total)</span>
              </span>
              <div className="flex gap-2">
                <button
                  onClick={handlePrevious}
                  disabled={page <= 1 || loading}
                  className="px-4 py-2 bg-background border border-border rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  Previous
                </button>
                <button
                  onClick={handleNext}
                  disabled={page >= data.pagination.totalPages || loading}
                  className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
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
