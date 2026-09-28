import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Activity, BarChart2, LayoutDashboard, Settings, Search, Bell, Folder, Link2 } from 'lucide-react';

export interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row text-text font-sans">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-r border-sidebar-border bg-sidebar-bg text-sidebar-text flex-shrink-0 flex flex-col">
        <div className="h-16 flex items-center px-6">
          <div className="bg-primary p-1.5 rounded-lg mr-3">
            <span className="text-white font-bold">&lt;/&gt;</span>
          </div>
          <div>
            <span className="font-bold tracking-tight block leading-tight">CodeStreak</span>
            <span className="text-[10px] text-sidebar-muted uppercase tracking-wider">Track. Build. Improve.</span>
          </div>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          <NavLink to="/dashboard" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <LayoutDashboard size={18} />
            Dashboard
          </NavLink>
          <NavLink to="/activity" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <Activity size={18} />
            Activity
          </NavLink>
          <NavLink to="/analytics" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <BarChart2 size={18} />
            Analytics
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <Folder size={18} /> Projects
          </NavLink>
          <NavLink to="/integrations" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <Link2 size={18} /> Integrations
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `flex items-center gap-3 px-4 py-2.5 rounded-lg transition-colors text-sm font-medium ${isActive ? 'bg-sidebar-active text-white shadow-sm' : 'text-sidebar-muted hover:bg-white/5 hover:text-white'}`}>
            <Settings size={18} /> Settings
          </NavLink>
        </nav>

        {/* Connection Status */}
        <div className="p-4 mt-auto">
          <div className="bg-white/5 border border-white/10 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
              <span className="text-sm font-medium text-white">System Connected</span>
            </div>
            <div className="text-xs text-sidebar-muted">VS Code connection active. Tracking coding activity.</div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        {/* Header */}
        <header className="h-16 border-b border-border bg-surface px-8 flex items-center justify-between sticky top-0 z-10">
          
          {/* Search Bar */}
          <div className="flex-1 max-w-2xl relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-textMuted" />
            </div>
            <input
              type="text"
              placeholder="Search sessions, projects, problems, or insights..."
              className="block w-full pl-10 pr-3 py-2 border border-border rounded-lg leading-5 bg-background text-text placeholder-textMuted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary sm:text-sm transition-shadow"
            />
          </div>
          
          {/* Right section */}
          <div className="flex items-center gap-6 ml-6">
            <button className="text-textMuted hover:text-text relative group">
              <Bell size={20} />
              <span className="absolute top-0 right-0 block h-2 w-2 rounded-full bg-red-500 ring-2 ring-surface"></span>
              <div className="absolute top-full right-0 mt-3 w-64 bg-surface border border-border rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 p-4 text-center">
                <p className="text-sm text-textMuted">No new notifications</p>
              </div>
            </button>
            
            <div className="flex items-center gap-3 border-l border-border pl-6 relative group cursor-pointer pb-2 -mb-2">
              <div className="flex flex-col items-end">
                <span className="text-sm font-semibold text-text">{user?.displayName || 'Developer'}</span>
                <span className="text-xs text-textMuted">Developer</span>
              </div>
              <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center text-white font-bold shadow-sm overflow-hidden flex-shrink-0">
                {user?.profileImageUrl ? (
                  <img src={user.profileImageUrl} alt="Profile" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement!.innerText = (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase(); }} />
                ) : (
                  (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase()
                )}
              </div>

              {/* Dropdown Menu */}
              <div className="absolute top-full right-0 mt-1 w-48 bg-surface border border-border rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 py-1">
                 <NavLink to="/profile" className="block px-4 py-2 text-sm text-text hover:bg-background">Profile</NavLink>
                 <NavLink to="/settings" className="block px-4 py-2 text-sm text-text hover:bg-background">Settings</NavLink>
                 <div className="border-t border-border my-1"></div>
                 <button onClick={logout} className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10">Logout</button>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
