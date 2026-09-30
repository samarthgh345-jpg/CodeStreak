import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { GitBranch, Code2, CheckCircle2, RefreshCw, AlertCircle, Shield, AlertTriangle, MonitorPlay } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDistanceToNow } from 'date-fns';

interface GitHubStatus {
  connected: boolean;
  username?: string;
  connectedAt?: string;
  lastSyncedAt?: string;
}

export function IntegrationsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [githubStatus, setGithubStatus] = useState<GitHubStatus | null>(null);
  
  // States
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{ synced: number; skipped: number; errors?: string[] } | null>(null);
  
  // Specific Error States
  const [rateLimited, setRateLimited] = useState(false);
  const [reauthRequired, setReauthRequired] = useState(false);
  const [genericError, setGenericError] = useState<string | null>(null);

  // LeetCode States
  const [leetCodeStatus, setLeetCodeStatus] = useState<GitHubStatus | null>(null); // Reuse interface for simplicity
  const [lcLoading, setLcLoading] = useState(true);
  const [lcConnecting, setLcConnecting] = useState(false);
  const [lcSyncing, setLcSyncing] = useState(false);
  const [lcSyncResult, setLcSyncResult] = useState<{ synced: number; skipped: number; errors?: string[] } | null>(null);
  const [lcGenericError, setLcGenericError] = useState<string | null>(null);
  const [lcUsernameInput, setLcUsernameInput] = useState('');

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    if (code && state) {
      handleCallback(code, state);
    } else {
      fetchGitHubStatus();
    }
    fetchLeetCodeStatus();
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearErrors = () => {
    setRateLimited(false);
    setReauthRequired(false);
    setGenericError(null);
    setSyncResult(null);
  };

  const clearLcErrors = () => {
    setLcGenericError(null);
    setLcSyncResult(null);
  };

  const fetchLeetCodeStatus = async () => {
    setLcLoading(true);
    clearLcErrors();
    try {
      const res = await apiFetch('/api/integrations/leetcode');
      if (res.success) {
        setLeetCodeStatus(res.data);
      }
    } catch (err: any) {
      setLcGenericError(err.data?.error?.message || 'Failed to fetch LeetCode status');
    } finally {
      setLcLoading(false);
    }
  };

  const handleLcConnect = async () => {
    setLcConnecting(true);
    clearLcErrors();
    try {
      const res = await apiFetch('/api/integrations/leetcode/connect', {
        method: 'POST',
        body: JSON.stringify({ username: lcUsernameInput.trim() })
      });
      if (res.success) {
        fetchLeetCodeStatus();
        setLcUsernameInput('');
      } else {
        setLcGenericError(res.error?.message || 'Failed to connect LeetCode');
      }
    } catch (err: any) {
      setLcGenericError(err.data?.error?.message || 'Failed to connect LeetCode');
    } finally {
      setLcConnecting(false);
    }
  };

  const handleLcDisconnect = async () => {
    if (!confirm('Disconnecting LeetCode removes CodeStreak\'s stored integration. Existing synced activity history will remain.\n\nAre you sure you want to disconnect?')) return;
    try {
      await apiFetch('/api/integrations/leetcode', { method: 'DELETE' });
      setLeetCodeStatus({ connected: false });
      clearLcErrors();
    } catch (err: any) {
      setLcGenericError(err.data?.error?.message || 'Failed to disconnect LeetCode');
    }
  };

  const handleLcSync = async () => {
    setLcSyncing(true);
    clearLcErrors();
    try {
      const res = await apiFetch('/api/integrations/leetcode/sync', { method: 'POST' });
      if (res.success) {
        setLcSyncResult({ 
          synced: res.data.synced, 
          skipped: res.data.skipped
        });
        fetchLeetCodeStatus();
      }
    } catch (err: any) {
      setLcGenericError(err.data?.error?.message || 'LeetCode sync failed');
    } finally {
      setLcSyncing(false);
    }
  };

  const fetchGitHubStatus = async () => {
    setLoading(true);
    clearErrors();
    try {
      const res = await apiFetch('/api/integrations/github');
      if (res.success) {
        setGithubStatus(res.data);
      }
    } catch (err: any) {
      setGenericError(err.data?.error?.message || 'Failed to fetch GitHub status');
    } finally {
      setLoading(false);
    }
  };

  const handleCallback = async (code: string, state: string) => {
    setConnecting(true);
    clearErrors();
    try {
      const res = await apiFetch('/api/integrations/github/callback', {
        method: 'POST',
        body: JSON.stringify({ code, state }),
      });
      if (res.success) {
        navigate('/integrations', { replace: true });
        fetchGitHubStatus();
      } else {
        setGenericError(res.error?.message || 'GitHub connection failed');
      }
    } catch (err: any) {
      setGenericError(err.data?.error?.message || 'GitHub connection failed');
    } finally {
      setConnecting(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    clearErrors();
    try {
      const res = await apiFetch('/api/integrations/github/connect');
      if (res.success && res.url) {
        window.location.href = res.url;
      }
    } catch (err: any) {
      setGenericError(err.data?.error?.message || 'Failed to initiate GitHub connection');
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnecting GitHub removes CodeStreak\'s stored GitHub authorization. Existing synced activity history will remain.\n\nAre you sure you want to disconnect?')) return;
    try {
      await apiFetch('/api/integrations/github', { method: 'DELETE' });
      setGithubStatus({ connected: false });
      clearErrors();
    } catch (err: any) {
      setGenericError(err.data?.error?.message || 'Failed to disconnect GitHub');
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    clearErrors();
    try {
      const res = await apiFetch('/api/integrations/github/sync', { method: 'POST' });
      if (res.success) {
        setSyncResult({ 
          synced: res.data.synced, 
          skipped: res.data.skipped,
          errors: res.data.errors
        });
        fetchGitHubStatus(); // refresh lastSyncedAt
      }
    } catch (err: any) {
      if (err.status === 429) {
        setRateLimited(true);
      } else if (err.status === 403) {
        setReauthRequired(true);
        setGithubStatus({ connected: false });
      } else {
        setGenericError(err.data?.error?.message || 'GitHub sync failed');
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-black text-text mb-2 tracking-tight">Integrations</h1>
        <p className="text-textMuted font-medium text-sm">Connect your developer tools and bring your coding activity into CodeStreak.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-12">
        {/* VS Code Card */}
        <div className="bg-surface border border-border/50 rounded-3xl p-8 shadow-sm relative flex flex-col h-full hover:shadow-md transition-shadow">
          <div className="absolute top-0 right-0 bg-emerald-500/10 text-emerald-600 text-xs font-bold px-4 py-2 rounded-bl-2xl rounded-tr-3xl flex items-center gap-1.5 uppercase tracking-wider">
            <CheckCircle2 size={14} /> Connected
          </div>
          
          <div className="flex items-center gap-5 mb-5 mt-2">
            <div className="w-16 h-16 bg-surface-blue rounded-2xl flex items-center justify-center text-blue-500 shadow-sm shrink-0">
              <MonitorPlay size={32} />
            </div>
            <div>
              <h3 className="font-black text-xl text-text leading-tight">VS Code</h3>
              <p className="text-sm text-textMuted font-medium">Editor Activity</p>
            </div>
          </div>
          
          <p className="text-textMuted text-sm mb-8 flex-1 font-medium">
            Track real coding sessions directly from your editor. CodeStreak records activity metadata, not your source code.
          </p>
          
          <div className="pt-5 border-t border-border/50 flex justify-between items-center">
            <span className="text-sm text-text font-bold flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-500" /> Tracked automatically
            </span>
          </div>
        </div>

        {/* GitHub Card */}
        <div className={`bg-surface border ${githubStatus?.connected ? 'border-border/50' : 'border-border/50'} rounded-3xl p-8 shadow-sm relative flex flex-col h-full hover:shadow-md transition-shadow`}>
          {githubStatus?.connected && !reauthRequired && (
            <div className="absolute top-0 right-0 bg-emerald-500/10 text-emerald-600 text-xs font-bold px-4 py-2 rounded-bl-2xl rounded-tr-3xl flex items-center gap-1.5 uppercase tracking-wider">
              <CheckCircle2 size={14} /> Connected
            </div>
          )}
          {reauthRequired && (
            <div className="absolute top-0 right-0 bg-red-500/10 text-red-600 text-xs font-bold px-4 py-2 rounded-bl-2xl rounded-tr-3xl flex items-center gap-1.5 uppercase tracking-wider">
              <AlertCircle size={14} /> Auth Expired
            </div>
          )}
          
          <div className="flex items-center gap-5 mb-5 mt-2">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${githubStatus?.connected || connecting || loading ? 'bg-text text-background' : 'bg-background text-textMuted border border-border/60'}`}>
              <GitBranch size={32} />
            </div>
            <div>
              <h3 className="font-black text-xl text-text leading-tight">GitHub</h3>
              {loading ? (
                <p className="text-sm text-textMuted font-medium">Loading...</p>
              ) : githubStatus?.connected && githubStatus.username ? (
                <p className="text-sm font-bold text-emerald-600">@{githubStatus.username}</p>
              ) : (
                <p className="text-sm text-textMuted font-medium">Not connected</p>
              )}
            </div>
          </div>
          
          <p className="text-textMuted text-sm mb-6 flex-1 font-medium">
            {githubStatus?.connected 
              ? "Repository and commit activity is available to CodeStreak." 
              : "Import repository and commit activity from GitHub."}
          </p>

          {/* GitHub States Feedback */}
          {syncResult && (
            <div className={`text-sm p-4 rounded-2xl mb-6 font-medium ${syncResult.errors ? 'bg-orange-500/10 text-orange-700' : 'bg-emerald-500/10 text-emerald-700'}`}>
              {syncResult.errors ? (
                <>
                  <div className="font-bold flex items-center gap-2 mb-2"><AlertTriangle size={16} /> Sync completed with issues</div>
                  <div>{syncResult.synced} new commits synced · {syncResult.skipped} duplicates skipped.</div>
                  <div className="mt-2 text-xs">{syncResult.errors.length} repos could not be accessed.</div>
                </>
              ) : (
                <>
                  <div className="font-bold flex items-center gap-2 mb-2"><CheckCircle2 size={16} /> Sync successful</div>
                  <div>{syncResult.synced} new commits synced · {syncResult.skipped} duplicates skipped.</div>
                </>
              )}
            </div>
          )}

          {rateLimited && (
             <div className="text-sm p-4 rounded-2xl mb-6 bg-orange-500/10 text-orange-700 font-medium">
               <div className="font-bold flex items-center gap-2 mb-2"><AlertTriangle size={16} /> GitHub API rate limit reached</div>
               <div>GitHub has temporarily limited API requests. Try syncing again later.</div>
             </div>
          )}

          {genericError && !rateLimited && !reauthRequired && (
             <div className="text-sm p-4 rounded-2xl mb-6 bg-red-500/10 text-red-700 font-medium">
               <div className="font-bold flex items-center gap-2 mb-2"><AlertCircle size={16} /> GitHub sync failed</div>
               <div>{genericError}. Try again.</div>
             </div>
          )}

          {reauthRequired && (
             <div className="text-sm p-4 rounded-2xl mb-6 bg-red-500/10 text-red-700 font-medium">
               <div className="font-bold flex items-center gap-2 mb-2"><AlertCircle size={16} /> GitHub authorization expired</div>
               <div>Reconnect GitHub to continue syncing activity.</div>
             </div>
          )}
          
          <div className="pt-5 border-t border-border/50 flex flex-wrap gap-4 justify-between items-center mt-auto">
            {githubStatus?.connected ? (
              <>
                <div className="flex items-center gap-4">
                  <button 
                    onClick={handleSync}
                    disabled={syncing || loading}
                    className="text-sm flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary/20 px-5 py-2.5 rounded-full transition-colors font-bold disabled:opacity-50"
                  >
                    <RefreshCw size={16} className={syncing ? "animate-spin" : ""} />
                    {syncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                  {githubStatus.lastSyncedAt && !syncing && (
                    <span className="text-xs text-textMuted font-bold uppercase tracking-wider hidden sm:inline-block">
                      Synced {formatDistanceToNow(new Date(githubStatus.lastSyncedAt), { addSuffix: true })}
                    </span>
                  )}
                </div>
                <button 
                  onClick={handleDisconnect}
                  disabled={syncing}
                  className="text-sm text-textMuted hover:text-red-500 transition-colors font-bold disabled:opacity-50 px-3 py-2"
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button 
                onClick={handleConnect}
                disabled={loading || connecting}
                className="w-full py-3.5 bg-text hover:bg-text/80 text-background rounded-full text-sm transition-colors font-black disabled:opacity-50 flex justify-center items-center gap-2 shadow-sm"
              >
                {connecting ? (
                  <>Connecting to GitHub...</>
                ) : (
                  <>Connect GitHub</>
                )}
              </button>
            )}
          </div>
        </div>

        {/* LeetCode Card */}
        <div className={`bg-surface border ${leetCodeStatus?.connected ? 'border-border/50' : 'border-border/50'} rounded-3xl p-8 shadow-sm relative flex flex-col h-full hover:shadow-md transition-shadow`}>
          {leetCodeStatus?.connected && (
            <div className="absolute top-0 right-0 bg-emerald-500/10 text-emerald-600 text-xs font-bold px-4 py-2 rounded-bl-2xl rounded-tr-3xl flex items-center gap-1.5 uppercase tracking-wider">
              <CheckCircle2 size={14} /> Connected
            </div>
          )}
          
          <div className="flex items-center gap-5 mb-5 mt-2">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${leetCodeStatus?.connected || lcConnecting || lcLoading ? 'bg-[#FFA116]/10 text-[#FFA116]' : 'bg-background text-textMuted border border-border/60'}`}>
              <Code2 size={32} />
            </div>
            <div>
              <h3 className="font-black text-xl text-text leading-tight">LeetCode</h3>
              {lcLoading ? (
                <p className="text-sm text-textMuted font-medium">Loading...</p>
              ) : leetCodeStatus?.connected && leetCodeStatus.username ? (
                <p className="text-sm font-bold text-emerald-600">@{leetCodeStatus.username}</p>
              ) : (
                <p className="text-sm text-textMuted font-medium">Not connected</p>
              )}
            </div>
          </div>
          
          <p className="text-textMuted text-sm mb-6 flex-1 font-medium">
            {leetCodeStatus?.connected 
              ? "Problem solving activity is available to CodeStreak." 
              : "Track your solved coding problems from LeetCode."}
          </p>

          {lcSyncResult && (
            <div className={`text-sm p-4 rounded-2xl mb-6 font-medium ${lcSyncResult.errors ? 'bg-orange-500/10 text-orange-700' : 'bg-emerald-500/10 text-emerald-700'}`}>
              {lcSyncResult.synced === 0 && lcSyncResult.skipped === 0 ? (
                <div className="font-bold flex items-center gap-2"><CheckCircle2 size={16} /> You're up to date.</div>
              ) : (
                <>
                  <div className="font-bold flex items-center gap-2 mb-2"><CheckCircle2 size={16} /> Sync successful</div>
                  <div>{lcSyncResult.synced} new problems synced · {lcSyncResult.skipped} already synced.</div>
                </>
              )}
            </div>
          )}

          {lcGenericError && (
             <div className="text-sm p-4 rounded-2xl mb-6 bg-red-500/10 text-red-700 font-medium">
               <div className="font-bold flex items-center gap-2 mb-2"><AlertCircle size={16} /> {lcGenericError}</div>
               <div>Try again.</div>
             </div>
          )}
          
          <div className="pt-5 border-t border-border/50 flex flex-wrap gap-4 justify-between items-center mt-auto">
            {leetCodeStatus?.connected ? (
              <>
                <div className="flex items-center gap-4">
                  <button 
                    onClick={handleLcSync}
                    disabled={lcSyncing || lcLoading}
                    className="text-sm flex items-center gap-2 bg-primary/10 text-primary hover:bg-primary/20 px-5 py-2.5 rounded-full transition-colors font-bold disabled:opacity-50"
                  >
                    <RefreshCw size={16} className={lcSyncing ? "animate-spin" : ""} />
                    {lcSyncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                  {leetCodeStatus.lastSyncedAt && !lcSyncing && (
                    <span className="text-xs text-textMuted font-bold uppercase tracking-wider hidden sm:inline-block">
                      Synced {formatDistanceToNow(new Date(leetCodeStatus.lastSyncedAt), { addSuffix: true })}
                    </span>
                  )}
                </div>
                <button 
                  onClick={handleLcDisconnect}
                  disabled={lcSyncing}
                  className="text-sm text-textMuted hover:text-red-500 transition-colors font-bold disabled:opacity-50 px-3 py-2"
                >
                  Disconnect
                </button>
              </>
            ) : (
              <div className="w-full flex gap-3">
                <input 
                  type="text" 
                  placeholder="LeetCode username" 
                  value={lcUsernameInput}
                  onChange={(e) => setLcUsernameInput(e.target.value)}
                  disabled={lcLoading || lcConnecting}
                  className="flex-1 bg-background border border-border/60 rounded-full px-5 py-3 text-sm font-medium focus:outline-none focus:border-primary disabled:opacity-50 shadow-sm"
                />
                <button 
                  onClick={handleLcConnect}
                  disabled={lcLoading || lcConnecting || !lcUsernameInput.trim()}
                  className="px-6 py-3 bg-text hover:bg-text/80 text-background rounded-full text-sm transition-colors font-bold disabled:opacity-50 flex items-center shadow-sm"
                >
                  {lcConnecting ? '...' : 'Connect'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-surface-blue/50 border border-blue-200/50 rounded-3xl p-6 shadow-sm max-w-3xl">
        <h4 className="font-black text-blue-600 flex items-center gap-3 mb-3 text-lg">
          <Shield size={22} className="text-blue-500"/>
          How CodeStreak uses your integrations
        </h4>
        <ul className="text-sm text-blue-900/80 space-y-2.5 list-disc pl-6 font-medium">
          <li><strong className="font-bold text-blue-900">VS Code:</strong> Collects activity metadata only. We do not collect source code or absolute file paths.</li>
          <li><strong className="font-bold text-blue-900">GitHub:</strong> Requests read-only access to repository and commit activity. Your OAuth access token is stored securely server-side and never displayed.</li>
        </ul>
      </div>
    </DashboardLayout>
  );
}
