import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Activity, BarChart2, LayoutDashboard, Settings, LogOut } from 'lucide-react';

export interface DashboardLayoutProps {
  children: ReactNode;
  title: string;
}

export function DashboardLayout({ children, title }: DashboardLayoutProps) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row text-text">
      {/* Sidebar */}
      <aside className="w-full md:w-64 border-r border-border bg-surface flex-shrink-0 flex flex-col">
        <div className="h-14 flex items-center px-6 border-b border-border">
          <span className="text-xl mr-2">🔥</span>
          <span className="font-bold tracking-tight">CodeStreak</span>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                isActive 
                  ? 'bg-primary/10 text-primary font-medium' 
                  : 'text-textMuted hover:bg-background hover:text-text'
              }`
            }
          >
            <LayoutDashboard size={18} />
            Overview
          </NavLink>
          
          <NavLink
            to="/activity"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                isActive 
                  ? 'bg-primary/10 text-primary font-medium' 
                  : 'text-textMuted hover:bg-background hover:text-text'
              }`
            }
          >
            <Activity size={18} />
            Activity
          </NavLink>
          
          <NavLink
            to="/analytics"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                isActive 
                  ? 'bg-primary/10 text-primary font-medium' 
                  : 'text-textMuted hover:bg-background hover:text-text'
              }`
            }
          >
            <BarChart2 size={18} />
            Analytics
          </NavLink>
          
          <div className="flex items-center gap-3 px-3 py-2 rounded-md text-textMuted/50 cursor-not-allowed">
            <Settings size={18} />
            Settings
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 border-b border-border bg-surface px-6 flex items-center justify-between sticky top-0 z-10">
          <h1 className="font-semibold text-lg text-text">{title}</h1>
          
          <div className="flex items-center gap-4 text-sm text-textMuted">
            <span className="hidden sm:inline-block">
              {user?.displayName || user?.email}
            </span>
            <button 
              onClick={logout} 
              className="flex items-center gap-1.5 text-textMuted hover:text-red-400 transition-colors"
              title="Logout"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline-block">Logout</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto">
          <div className="max-w-4xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
