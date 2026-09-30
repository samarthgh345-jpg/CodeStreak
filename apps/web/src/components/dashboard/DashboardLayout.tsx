import type { ReactNode } from 'react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { DashboardSearchContext } from '../../contexts/DashboardSearchContext';
import { useAuth } from '../../contexts/AuthContext';
import { Activity, BarChart2, LayoutDashboard, Settings, Search, Bell, Folder, Link2 } from 'lucide-react';

export interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [searchQuery, setSearchQuery] = useState('');

  const navItems = [
    { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
    { to: '/activity', label: 'Activity', icon: Activity },
    { to: '/analytics', label: 'Analytics', icon: BarChart2 },
    { to: '/projects', label: 'Projects', icon: Folder },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <DashboardSearchContext.Provider value={{ searchQuery, setSearchQuery }}>
      <div className="min-h-screen md:h-screen md:overflow-hidden bg-background flex flex-col md:flex-row text-text font-sans">
        {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 border-r border-sidebar-border bg-sidebar-bg text-sidebar-text flex-shrink-0 flex-col">
        <div className="h-20 flex items-center px-8">
          <div className="bg-primary p-2 rounded-xl mr-3 shadow-sm shadow-primary/20">
            <span className="text-white font-bold text-sm">&lt;/&gt;</span>
          </div>
          <div>
            <span className="font-bold tracking-tight block leading-tight text-lg text-sidebar-text">CodeStreak</span>
            <span className="text-[10px] text-sidebar-text-muted uppercase tracking-widest font-semibold">Track. Build. Improve.</span>
          </div>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
          {navItems.map(item => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-2xl transition-all text-sm font-medium ${isActive ? 'bg-primary/10 text-primary' : 'text-sidebar-text-muted hover:bg-sidebar-border/50 hover:text-sidebar-text'}`}>
              <item.icon size={20} className={location.pathname === item.to ? 'text-primary' : ''} />
              {item.label}
            </NavLink>
          ))}
          <NavLink to="/integrations" className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-2xl transition-all text-sm font-medium ${isActive ? 'bg-primary/10 text-primary' : 'text-sidebar-text-muted hover:bg-sidebar-border/50 hover:text-sidebar-text'}`}>
            <Link2 size={20} className={location.pathname === '/integrations' ? 'text-primary' : ''} /> 
            Integrations
          </NavLink>
        </nav>

        {/* Connection Status */}
        <div className="p-4 mt-auto">
          <div className="bg-surface-blue border border-border/50 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
              <span className="text-sm font-medium text-text">System Connected</span>
            </div>
            <div className="text-xs text-textMuted">VS Code connection active. Tracking coding activity.</div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between h-16 px-4 bg-surface border-b border-border sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <div className="bg-primary p-1.5 rounded-lg">
            <span className="text-white font-bold text-xs">&lt;/&gt;</span>
          </div>
          <span className="font-bold text-text">CodeStreak</span>
        </div>
        <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center text-white font-bold shadow-sm overflow-hidden flex-shrink-0">
          {user?.profileImageUrl ? (
            <img src={user.profileImageUrl} alt="Profile" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement!.innerText = (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase(); }} />
          ) : (
            (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase()
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-background relative">
        {/* Desktop Header */}
        <header className="hidden md:flex h-20 border-b border-border bg-surface px-8 items-center justify-between sticky top-0 z-10">
          {/* Search Bar */}
          <div className="flex-1 max-w-xl relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-textMuted" />
            </div>
            <input
              type="text"
              placeholder="Search sessions, projects, problems..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="block w-full pl-11 pr-4 py-2.5 border-none bg-background rounded-full leading-5 text-text placeholder-textMuted focus:outline-none focus:ring-2 focus:ring-primary/20 sm:text-sm transition-shadow"
            />
          </div>
          
          {/* Right section */}
          <div className="flex items-center gap-6 ml-6">
            <button className="text-textMuted hover:text-text relative group p-2 rounded-full hover:bg-background transition-colors">
              <Bell size={20} />
              <span className="absolute top-1 right-2 block h-2 w-2 rounded-full bg-primary ring-2 ring-surface"></span>
              <div className="absolute top-full right-0 mt-2 w-64 bg-surface border border-border rounded-2xl shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 p-4 text-center">
                <p className="text-sm text-textMuted">No new notifications</p>
              </div>
            </button>
            
            <div className="flex items-center gap-3 pl-4 relative group cursor-pointer border-l border-border pb-1">
              <div className="flex flex-col items-end">
                <span className="text-sm font-semibold text-text">{user?.displayName || 'Developer'}</span>
              </div>
              <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center text-white font-bold shadow-sm overflow-hidden flex-shrink-0">
                {user?.profileImageUrl ? (
                  <img src={user.profileImageUrl} alt="Profile" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement!.innerText = (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase(); }} />
                ) : (
                  (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase()
                )}
              </div>

              {/* Dropdown Menu */}
              <div className="absolute top-full right-0 mt-2 w-48 bg-surface border border-border rounded-2xl shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 p-2">
                 <NavLink to="/profile" className="block px-4 py-2 text-sm text-text hover:bg-background rounded-xl">Profile</NavLink>
                 <NavLink to="/settings" className="block px-4 py-2 text-sm text-text hover:bg-background rounded-xl">Settings</NavLink>
                 <div className="border-t border-border my-2 mx-2"></div>
                 <button onClick={logout} className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-xl">Logout</button>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-8 overflow-y-auto pb-24 md:pb-8">
          <div className="max-w-5xl mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-surface border-t border-border z-30 pb-safe">
        <div className="flex items-center justify-around px-2 py-2">
          {navItems.map(item => {
            const isActive = location.pathname === item.to;
            return (
              <NavLink key={item.to} to={item.to} className="flex flex-col items-center justify-center p-2 w-full">
                <div className={`p-1.5 rounded-xl transition-colors ${isActive ? 'bg-primary/10' : ''}`}>
                  <item.icon size={22} className={isActive ? 'text-primary' : 'text-textMuted'} />
                </div>
                <span className={`text-[10px] mt-1 font-medium ${isActive ? 'text-primary' : 'text-textMuted'}`}>
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
    </DashboardSearchContext.Provider>
  );
}
