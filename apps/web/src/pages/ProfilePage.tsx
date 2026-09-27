import { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { apiFetch } from '../lib/api';
import type { SessionStats, StreakStats } from '../types/stats';
import { formatDuration } from '../utils/format';
import { useAuth } from '../contexts/AuthContext';
import { MapPin, Calendar, Clock, Flame, Code2, Award, Briefcase } from 'lucide-react';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [streak, setStreak] = useState<StreakStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [statsRes, streakRes] = await Promise.all([
          apiFetch('/api/sessions/stats').catch((err) => {
            if (err.status === 401) throw err;
            return { success: false };
          }),
          apiFetch('/api/sessions/streak').catch((err) => {
            if (err.status === 401) throw err;
            return { success: false };
          })
        ]);
        
        if (statsRes.success) setStats(statsRes.data);
        if (streakRes.success) setStreak(streakRes.data);
      } catch (err: any) {
        if (err.status === 401) {
          logout();
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <DashboardLayout>
      <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden mb-8">
        <div className="h-32 bg-gradient-to-r from-primary/80 to-blue-600/80"></div>
        <div className="px-8 pb-8 relative">
          <div className="flex flex-col sm:flex-row items-center sm:items-end -mt-12 sm:-mt-16 mb-4 gap-4">
            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-surface bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center text-white font-bold text-4xl shadow-md z-10">
              {(user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase()}
            </div>
            <div className="flex-1 text-center sm:text-left pt-14 sm:pt-0">
              <h1 className="text-2xl font-bold text-text">{user?.displayName || 'Developer'}</h1>
              <p className="text-textMuted flex items-center justify-center sm:justify-start gap-1 mt-1">
                <Briefcase size={14} /> Full Stack Developer
              </p>
            </div>
            <div className="flex gap-3">
              <button className="px-4 py-2 bg-primary text-white font-medium rounded-lg shadow-sm hover:bg-primary/90 transition-colors text-sm">
                Share Profile
              </button>
            </div>
          </div>
          
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-6 text-sm text-textMuted mt-6 border-t border-border pt-6">
            <div className="flex items-center gap-1.5"><MapPin size={16} /> Remote</div>
            <div className="flex items-center gap-1.5"><Calendar size={16} /> Joined 2026</div>
            <div className="flex items-center gap-1.5 font-medium text-text">{user?.email}</div>
          </div>
        </div>
      </div>

      <h2 className="text-xl font-bold text-text mb-4">Developer Stats</h2>
      
      {loading ? (
        <div className="flex items-center justify-center py-12 text-textMuted">
          Loading statistics...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-textMuted text-sm">Current Streak</h3>
              <div className="p-2 bg-orange-50 text-orange-600 rounded-lg"><Flame size={18} /></div>
            </div>
            <div className="text-3xl font-bold text-text mb-1">{streak?.currentStreak || 0}</div>
            <p className="text-xs text-textMuted">Days in a row</p>
          </div>
          
          <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-textMuted text-sm">Longest Streak</h3>
              <div className="p-2 bg-yellow-50 text-yellow-600 rounded-lg"><Award size={18} /></div>
            </div>
            <div className="text-3xl font-bold text-text mb-1">{streak?.longestStreak || 0}</div>
            <p className="text-xs text-textMuted">Personal best</p>
          </div>
          
          <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-textMuted text-sm">Coding Time</h3>
              <div className="p-2 bg-blue-50 text-blue-600 rounded-lg"><Clock size={18} /></div>
            </div>
            <div className="text-3xl font-bold text-text mb-1">{stats ? formatDuration(stats.totalDurationSeconds) : '0m'}</div>
            <p className="text-xs text-textMuted">Total time tracked</p>
          </div>
          
          <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-textMuted text-sm">Total Sessions</h3>
              <div className="p-2 bg-purple-50 text-purple-600 rounded-lg"><Code2 size={18} /></div>
            </div>
            <div className="text-3xl font-bold text-text mb-1">{stats?.totalSessions || 0}</div>
            <p className="text-xs text-textMuted">Across all projects</p>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
