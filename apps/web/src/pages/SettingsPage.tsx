import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { User, Shield, Monitor, MonitorPlay, Save } from 'lucide-react';

export function SettingsPage() {
  const { user } = useAuth();

  return (
    <DashboardLayout>
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-text mb-2">Settings</h2>
        <p className="text-textMuted">Manage your account preferences and tracking configuration.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        {/* Settings Navigation */}
        <div className="col-span-1">
          <nav className="flex flex-col space-y-1">
            <button className="flex items-center gap-3 px-3 py-2.5 bg-primary/10 text-primary font-medium rounded-lg text-sm transition-colors">
              <User size={16} /> Account
            </button>
            <button className="flex items-center gap-3 px-3 py-2.5 text-textMuted hover:bg-surface hover:text-text rounded-lg text-sm transition-colors">
              <Monitor size={16} /> Appearance
            </button>
            <button className="flex items-center gap-3 px-3 py-2.5 text-textMuted hover:bg-surface hover:text-text rounded-lg text-sm transition-colors">
              <MonitorPlay size={16} /> Tracking
            </button>
            <button className="flex items-center gap-3 px-3 py-2.5 text-textMuted hover:bg-surface hover:text-text rounded-lg text-sm transition-colors">
              <Shield size={16} /> Security
            </button>
          </nav>
        </div>

        {/* Settings Content */}
        <div className="col-span-1 md:col-span-3 space-y-6">
          <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-background/50">
              <h3 className="font-semibold text-text">Account Details</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-1">Display Name</label>
                  <input 
                    type="text" 
                    value={user?.displayName || ''} 
                    readOnly
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none opacity-80 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-1">Email Address</label>
                  <input 
                    type="email" 
                    value={user?.email || ''} 
                    readOnly
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none opacity-80 cursor-not-allowed"
                  />
                </div>
              </div>
              <p className="text-xs text-textMuted pt-2">
                * Profile editing is currently managed by your authentication provider.
              </p>
            </div>
          </div>

          <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-background/50">
              <h3 className="font-semibold text-text">Developer Tracking</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Strict Streak Mode</h4>
                  <p className="text-xs text-textMuted mt-1">Require at least 30 minutes of coding to maintain your streak.</p>
                </div>
                <label className="relative inline-flex items-center cursor-not-allowed opacity-70">
                  <input type="checkbox" className="sr-only peer" disabled />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Idle Timeout</h4>
                  <p className="text-xs text-textMuted mt-1">Time before a session is marked inactive.</p>
                </div>
                <select disabled className="px-3 py-2 bg-background border border-border rounded-lg text-sm text-text cursor-not-allowed opacity-80">
                  <option>5 minutes</option>
                  <option>10 minutes</option>
                  <option>15 minutes</option>
                </select>
              </div>
              <p className="text-xs text-textMuted pt-2">
                * Advanced tracking settings will be available in a future update. CodeStreak defaults to a 5-minute idle timeout.
              </p>
            </div>
          </div>
          
          <div className="flex justify-end">
            <button disabled className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white font-medium rounded-lg opacity-50 cursor-not-allowed transition-opacity">
              <Save size={16} /> Save Changes
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
