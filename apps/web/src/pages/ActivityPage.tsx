import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import type { SessionsResponse } from '../types/session';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { SessionTable } from '../components/dashboard/SessionTable';
import { useAuth } from '../contexts/AuthContext';

export function ActivityPage() {
  const { logout } = useAuth();
  const [data, setData] = useState<SessionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const limit = 20;

  const fetchSessions = async (currentPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/sessions?page=${currentPage}&limit=${limit}`);
      if (res.success) {
        setData(res.data);
      } else {
        setError('Unable to load your coding sessions.');
      }
    } catch (err: any) {
      if (err.status === 401) {
        logout();
      } else {
        setError('Unable to load your coding sessions.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions(page);
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return (
    <DashboardLayout title="Recent Activity">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-text">Recent Sessions</h2>
        <p className="text-textMuted text-sm mt-1">
          A detailed log of your coding activity tracked by CodeStreak.
        </p>
      </div>

      {error ? (
        <div className="bg-red-900/20 border border-red-500/50 p-6 rounded-md text-center">
          <p className="text-red-400 mb-4">{error}</p>
          <button 
            onClick={() => fetchSessions(page)}
            className="px-4 py-2 bg-surface border border-border rounded hover:bg-background transition-colors text-text text-sm"
          >
            Retry
          </button>
        </div>
      ) : loading && !data ? (
        <div className="flex items-center justify-center py-20 text-textMuted">
          Loading sessions...
        </div>
      ) : data ? (
        <>
          <SessionTable sessions={data.sessions} />
          
          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 bg-surface border border-border p-4 rounded-md shadow-sm">
              <span className="text-sm text-textMuted">
                Showing page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} total sessions)
              </span>
              <div className="flex gap-2">
                <button
                  onClick={handlePrevious}
                  disabled={page <= 1 || loading}
                  className="px-4 py-2 bg-background border border-border rounded text-sm hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Previous
                </button>
                <button
                  onClick={handleNext}
                  disabled={page >= data.pagination.totalPages || loading}
                  className="px-4 py-2 bg-background border border-border rounded text-sm hover:bg-surface disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      ) : null}
    </DashboardLayout>
  );
}
