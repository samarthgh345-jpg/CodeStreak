import { useState } from 'react';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { User, Shield, Monitor, MonitorPlay, Save } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { linkGoogleAccount, updatePreferences, changePassword, updateProfile } from '../lib/api';

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<boolean>(false);
  const [activeSection, setActiveSection] = useState<'account' | 'appearance' | 'tracking' | 'security'>('account');

  const [strictStreakMode, setStrictStreakMode] = useState(user?.preferences?.strictStreakMode ?? false);
  const [idleTimeoutMinutes, setIdleTimeoutMinutes] = useState(user?.preferences?.idleTimeoutMinutes ?? 5);
  const [enableTracking, setEnableTracking] = useState(user?.preferences?.enableTracking ?? true);
  const [autoSync, setAutoSync] = useState(user?.preferences?.autoSync ?? true);
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(user?.preferences?.theme ?? 'system');
  
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const hasChanges = strictStreakMode !== (user?.preferences?.strictStreakMode ?? false) ||
                     idleTimeoutMinutes !== (user?.preferences?.idleTimeoutMinutes ?? 5) ||
                     enableTracking !== (user?.preferences?.enableTracking ?? true) ||
                     autoSync !== (user?.preferences?.autoSync ?? true) ||
                     theme !== (user?.preferences?.theme ?? 'system');

  const isGoogleLinked = user?.authProvider === 'google' || user?.authProvider === 'both' || !!user?.googleId;

  const handleSave = async () => {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const res = await updatePreferences({ strictStreakMode, idleTimeoutMinutes, enableTracking, autoSync, theme });
      if (res.success && res.data?.preferences) {
        setSaveMessage({ type: 'success', text: 'Settings saved successfully.' });
        if (user) {
          updateUser({ ...user, preferences: res.data.preferences });
        }
      } else {
        setSaveMessage({ type: 'error', text: res.error?.message || 'Failed to save settings.' });
      }
    } catch (err: any) {
      setSaveMessage({ type: 'error', text: 'Network error. Please try again.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: any) => {
    if (!credentialResponse.credential) return;
    setLinkError(null);
    setLinkSuccess(false);
    try {
      const res = await linkGoogleAccount(credentialResponse.credential);
      if (res.success && res.data?.user) {
        updateUser(res.data.user);
        setLinkSuccess(true);
      } else {
        setLinkError(res.error?.message || 'Google account linking failed');
      }
    } catch (err: any) {
      if (err.status === 401) {
        setLinkError('Your session has expired. Please sign in again.');
      } else if (err.data && err.data.error) {
        setLinkError(err.data.error.message || 'Google account linking failed');
      } else {
        setLinkError('Network error or backend is unavailable');
      }
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordMessage({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    
    setIsChangingPassword(true);
    setPasswordMessage(null);
    try {
      const res = await changePassword({ currentPassword, newPassword });
      if (res.success) {
        setPasswordMessage({ type: 'success', text: 'Password changed successfully.' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordMessage({ type: 'error', text: res.error?.message || 'Failed to change password.' });
      }
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: err.data?.error?.message || 'Network error. Please try again.' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSavePhoto = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingPhoto(true);
    setPhotoMessage(null);
    try {
      const res = await updateProfile({ profileImageUrl: photoUrlInput || null });
      if (res.success && res.data?.user) {
        updateUser(res.data.user);
        setShowPhotoModal(false);
        setPhotoUrlInput('');
      } else {
        setPhotoMessage({ type: 'error', text: res.error?.message || 'Failed to update profile picture.' });
      }
    } catch (err: any) {
      setPhotoMessage({ type: 'error', text: err.data?.error?.message || 'Network error. Please try again.' });
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setIsSavingPhoto(true);
    setPhotoMessage(null);
    try {
      const res = await updateProfile({ profileImageUrl: null });
      if (res.success && res.data?.user) {
        updateUser(res.data.user);
      } else {
        setPhotoMessage({ type: 'error', text: res.error?.message || 'Failed to remove profile picture.' });
      }
    } catch (err: any) {
      setPhotoMessage({ type: 'error', text: err.data?.error?.message || 'Network error. Please try again.' });
    } finally {
      setIsSavingPhoto(false);
    }
  };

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
            <button onClick={() => setActiveSection('account')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-lg text-sm transition-colors ${activeSection === 'account' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <User size={16} /> Account
            </button>
            <button onClick={() => setActiveSection('appearance')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-lg text-sm transition-colors ${activeSection === 'appearance' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <Monitor size={16} /> Appearance
            </button>
            <button onClick={() => setActiveSection('tracking')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-lg text-sm transition-colors ${activeSection === 'tracking' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <MonitorPlay size={16} /> Tracking
            </button>
            <button onClick={() => setActiveSection('security')} className={`flex items-center justify-between px-3 py-2.5 font-medium rounded-lg text-sm transition-colors ${activeSection === 'security' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <div className="flex items-center gap-3"><Shield size={16} /> Security</div>
              <span className="text-[10px] uppercase bg-surface px-1.5 py-0.5 rounded">Soon</span>
            </button>
          </nav>
        </div>

        {/* Settings Content */}
        <div className="col-span-1 md:col-span-3 space-y-6">
          {activeSection === 'account' && (
          <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-background/50">
              <h3 className="font-semibold text-text">Account Details</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="mb-6">
                <h4 className="font-medium text-text text-sm mb-4">Profile</h4>
                <div className="flex items-center gap-6">
                  <div className="h-20 w-20 rounded-full bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center text-white text-2xl font-bold shadow-sm overflow-hidden flex-shrink-0">
                    {user?.profileImageUrl ? (
                      <img src={user.profileImageUrl} alt="Profile" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.parentElement!.innerText = (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase(); }} />
                    ) : (
                      (user?.displayName?.[0] || user?.email?.[0] || 'D').toUpperCase()
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                      <button 
                        onClick={() => { setPhotoUrlInput(user?.profileImageUrl || ''); setShowPhotoModal(true); }}
                        className="px-3 py-1.5 bg-primary/10 text-primary font-medium rounded-lg text-sm hover:bg-primary/20 transition-colors"
                      >
                        Change photo
                      </button>
                      <button 
                        onClick={handleRemovePhoto}
                        disabled={!user?.profileImageUrl || isSavingPhoto}
                        className={`px-3 py-1.5 text-red-500 font-medium rounded-lg text-sm border border-red-500/20 transition-colors ${(!user?.profileImageUrl || isSavingPhoto) ? 'opacity-50 cursor-not-allowed' : 'hover:bg-red-500/10'}`}
                      >
                        Remove photo
                      </button>
                    </div>
                    {photoMessage && (
                      <span className={`text-xs ${photoMessage.type === 'success' ? 'text-green-500' : 'text-red-500'}`}>
                        {photoMessage.text}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Photo Modal */}
              {showPhotoModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                  <div className="bg-surface border border-border rounded-xl shadow-lg w-full max-w-md p-6">
                    <h3 className="text-lg font-bold text-text mb-2">Change Profile Picture</h3>
                    <p className="text-sm text-textMuted mb-4">Enter a URL to your new profile picture.</p>
                    <form onSubmit={handleSavePhoto}>
                      <input
                        type="url"
                        value={photoUrlInput}
                        onChange={(e) => setPhotoUrlInput(e.target.value)}
                        placeholder="https://example.com/avatar.jpg"
                        className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:border-primary mb-4"
                        required
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPhotoModal(false)}
                          className="px-4 py-2 text-textMuted hover:text-text rounded-lg text-sm transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingPhoto}
                          className={`px-4 py-2 bg-primary text-white font-medium rounded-lg text-sm transition-opacity ${isSavingPhoto ? 'opacity-50 cursor-not-allowed' : 'hover:bg-primary/90'}`}
                        >
                          {isSavingPhoto ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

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

              <div className="pt-4 mt-4 border-t border-border">
                <h4 className="font-medium text-text text-sm mb-3">Authentication</h4>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-background border border-border rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-text">Google Account</p>
                    <p className="text-xs text-textMuted mt-0.5">
                      {isGoogleLinked ? 'Google account linked' : 'Google account not linked'}
                    </p>
                  </div>

                  {!isGoogleLinked && (
                    <div className="w-auto relative z-0">
                      <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() => setLinkError('Google authentication failed. Please try again.')}
                        shape="rectangular"
                        size="medium"
                        text="continue_with"
                      />
                    </div>
                  )}
                </div>

                {linkError && (
                  <div className="mt-3 text-sm text-red-500 bg-red-500/10 p-3 rounded-lg border border-red-500/20">
                    {linkError}
                  </div>
                )}

                {linkSuccess && (
                  <div className="mt-3 text-sm text-green-500 bg-green-500/10 p-3 rounded-lg border border-green-500/20">
                    Google account linked successfully.
                  </div>
                )}
              </div>

              <p className="text-xs text-textMuted pt-2">
                * Profile editing is currently managed by your authentication provider.
              </p>
            </div>
          </div>
          )}

          {activeSection === 'appearance' && (
          <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-background/50">
              <h3 className="font-semibold text-text">Appearance</h3>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex flex-col gap-4">
                <div>
                  <h4 className="font-medium text-text text-sm">Theme</h4>
                  <p className="text-xs text-textMuted mt-1">Select your preferred color scheme.</p>
                </div>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="theme" value="system" checked={theme === 'system'} onChange={() => setTheme('system')} className="w-4 h-4 text-primary focus:ring-primary border-border bg-background" />
                    <span className="text-sm text-text font-medium">System</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="theme" value="light" checked={theme === 'light'} onChange={() => setTheme('light')} className="w-4 h-4 text-primary focus:ring-primary border-border bg-background" />
                    <span className="text-sm text-text font-medium">Light</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="theme" value="dark" checked={theme === 'dark'} onChange={() => setTheme('dark')} className="w-4 h-4 text-primary focus:ring-primary border-border bg-background" />
                    <span className="text-sm text-text font-medium">Dark</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
          )}

          {activeSection === 'tracking' && (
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
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={strictStreakMode} onChange={(e) => setStrictStreakMode(e.target.checked)} />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Idle Timeout</h4>
                  <p className="text-xs text-textMuted mt-1">Time before a session is marked inactive.</p>
                </div>
                <select value={idleTimeoutMinutes} onChange={(e) => setIdleTimeoutMinutes(Number(e.target.value))} className="px-3 py-2 bg-background border border-border rounded-lg text-sm text-text">
                  <option value={5}>5 minutes</option>
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                </select>
              </div>
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Enable Activity Tracking</h4>
                  <p className="text-xs text-textMuted mt-1">Record new coding sessions automatically.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={enableTracking} onChange={(e) => setEnableTracking(e.target.checked)} />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Automatic Sync</h4>
                  <p className="text-xs text-textMuted mt-1">Automatically sync completed sessions to CodeStreak.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={autoSync} onChange={(e) => setAutoSync(e.target.checked)} />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
              <p className="text-xs text-textMuted pt-2">
                * These settings override your VS Code local configuration when authenticated.
              </p>
            </div>
          </div>
          )}

          {activeSection === 'security' && (
          <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border bg-background/50">
              <h3 className="font-semibold text-text">Security</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <h4 className="font-medium text-text text-sm">Password</h4>
                <p className="text-xs text-textMuted mt-1">Change your CodeStreak account password.</p>
              </div>
              
              {user?.authProvider === 'google' ? (
                <div className="bg-blue-500/10 text-blue-500 p-4 rounded-lg border border-blue-500/20 text-sm">
                  Your account currently uses Google authentication and does not have a CodeStreak password to change.
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-4 pt-2">
                  <div>
                    <label className="block text-sm font-medium text-textMuted mb-1">Current Password</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-textMuted mb-1">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-textMuted mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:border-primary"
                    />
                  </div>

                  {passwordMessage && (
                    <div className={`text-sm p-3 rounded-lg border ${passwordMessage.type === 'success' ? 'text-green-500 bg-green-500/10 border-green-500/20' : 'text-red-500 bg-red-500/10 border-red-500/20'}`}>
                      {passwordMessage.text}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isChangingPassword}
                      className={`px-4 py-2 bg-primary text-white font-medium rounded-lg text-sm transition-opacity ${isChangingPassword ? 'opacity-50 cursor-not-allowed' : 'hover:bg-primary/90'}`}
                    >
                      {isChangingPassword ? 'Changing...' : 'Change Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              {saveMessage && (
                <span className={`text-sm ${saveMessage.type === 'success' ? 'text-green-500' : 'text-red-500'}`}>
                  {saveMessage.text}
                </span>
              )}
            </div>
            <button
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className={`flex items-center gap-2 px-6 py-2.5 bg-primary text-white font-medium rounded-lg transition-opacity ${(!hasChanges || isSaving) ? 'opacity-50 cursor-not-allowed' : 'hover:bg-primary/90'}`}
            >
              <Save size={16} /> {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
