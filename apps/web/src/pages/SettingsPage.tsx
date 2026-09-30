import { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/dashboard/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { User, Shield, Monitor, MonitorPlay, Save, CreditCard, Check, Clock, Download } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import { useRazorpay } from 'react-razorpay';
import { linkGoogleAccount, updatePreferences, changePassword, updateProfile, getSubscription, getSubscriptionPlans, createRazorpaySubscription, cancelSubscription, resumeSubscription, getPaymentHistory, changePlan } from '../lib/api';
import type { Subscription, PlanConfig, Payment, PaymentPagination } from '../types/subscription';

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<boolean>(false);
  const [activeSection, setActiveSection] = useState<'account' | 'appearance' | 'tracking' | 'security' | 'billing' | 'export'>('account');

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

  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<PlanConfig[]>([]);
  const [loadingBilling, setLoadingBilling] = useState(false);
  const [checkoutLoadingId, setCheckoutLoadingId] = useState<string | null>(null);
  const [billingMessage, setBillingMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentPagination, setPaymentPagination] = useState<PaymentPagination | null>(null);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentPage, setPaymentPage] = useState(1);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const [exportFormat, setExportFormat] = useState<'json' | 'csv'>('json');
  const [exportSource, setExportSource] = useState<'ALL' | 'VS_CODE' | 'GITHUB' | 'LEETCODE'>('ALL');
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const { Razorpay } = useRazorpay();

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


  const refreshSubscription = () => {
    setLoadingBilling(true);
    Promise.all([getSubscription(), getSubscriptionPlans()])
      .then(([subRes, plansRes]) => {
        if (subRes.success) setSubscription(subRes.data.subscription);
        if (plansRes.success) {
          const order: any = { FREE: 1, DEVELOPER: 2, PRO: 3, BUILDER: 4 };
          setPlans(plansRes.data.plans.sort((a: any, b: any) => order[a.id] - order[b.id]));
        }
      })
      .finally(() => setLoadingBilling(false));
  };

  const fetchPayments = (page: number) => {
    setLoadingPayments(true);
    setPaymentError(null);
    getPaymentHistory({ page, limit: 10 })
      .then((res) => {
        if (res.success) {
          setPayments(res.data.payments);
          setPaymentPagination(res.data.pagination);
        } else {
          setPaymentError('Failed to load payment history.');
        }
      })
      .catch(() => setPaymentError('Failed to load payment history.'))
      .finally(() => setLoadingPayments(false));
  };

  useEffect(() => {
    if (activeSection === 'billing' || activeSection === 'export') {
      if (!subscription) refreshSubscription();
      if (activeSection === 'billing') {
        fetchPayments(1);
        setPaymentPage(1);
      }
    }
  }, [activeSection]);

  const handleExport = async () => {
    setIsExporting(true);
    setExportMessage(null);
    try {
      const token = localStorage.getItem('codestreak.auth.token');
      const params = new URLSearchParams({ format: exportFormat });
      if (exportSource !== 'ALL') params.append('source', exportSource);
      if (exportFrom) params.append('from', exportFrom);
      if (exportTo) params.append('to', exportTo);

      const url = `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/export?${params.toString()}`;
      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) {
        let errMsg = 'Export failed.';
        try {
          const errData = await response.json();
          errMsg = errData.error?.message || errMsg;
        } catch (e) {}
        throw new Error(errMsg);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = `codestreak-export-${new Date().toISOString().split('T')[0]}.${exportFormat}`;
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match) filename = match[1];
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      setExportMessage({ type: 'success', text: 'Export downloaded successfully.' });
    } catch (err: any) {
      setExportMessage({ type: 'error', text: err.message || 'Failed to export data.' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSubscribe = async (planId: string) => {
    if (!Razorpay) {
      setBillingMessage({ type: 'error', text: 'Payment system not loaded. Please try again later.' });
      return;
    }

    setCheckoutLoadingId(planId);
    setBillingMessage(null);

    try {
      const res = await createRazorpaySubscription(planId);
      if (!res.success || !res.data?.subscriptionId) {
        throw new Error(res.error?.message || 'Failed to initialize checkout.');
      }

      const options: any = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        subscription_id: res.data.subscriptionId,
        name: 'CodeStreak',
        description: `CodeStreak ${planId} Subscription`,
        prefill: {
          email: user?.email || '',
          name: user?.displayName || '',
        },
        theme: {
          color: '#6366f1',
        },
        handler: function () {
          setBillingMessage({ type: 'success', text: 'Payment submitted. Your subscription will be activated after payment verification.' });
          refreshSubscription();
        },
        modal: {
          ondismiss: function () {
            setCheckoutLoadingId(null);
          },
        },
      };

      const rzp = new Razorpay(options);
      rzp.on('payment.failed', function () {
        setBillingMessage({ type: 'error', text: 'Payment failed. Please try again.' });
      });
      rzp.open();
    } catch (err: any) {
      setBillingMessage({ type: 'error', text: err.data?.error?.message || err.message || 'Network error. Please try again.' });
      setCheckoutLoadingId(null);
    }
  };

  const handleChangePlan = async (planId: string) => {
    setCheckoutLoadingId(planId);
    setBillingMessage(null);

    try {
      const res = await changePlan(planId);

      if (!res.success) {
        throw new Error(res.error?.message || 'Failed to change plan.');
      }

      setBillingMessage({
        type: 'success',
        text: res.data?.message ||
          'Plan change requested. Your plan will update after payment provider confirmation.',
      });

      // Refresh subscription/payment information.
      refreshSubscription();
      fetchPayments(1);
    } catch (err: any) {
      setBillingMessage({
        type: 'error',
        text:
          err?.data?.error?.message ||
          err?.message ||
          'Failed to change plan. Please try again.',
      });
    } finally {
      setCheckoutLoadingId(null);
    }
  };

  // Cancel the active subscription (schedules cancellation at period end)
  const handleCancel = async () => {
    setBillingMessage(null);
    try {
      const res = await cancelSubscription();
      if (res.success) {
        setBillingMessage({ type: 'success', text: res.data?.message || 'Subscription cancellation scheduled.' });
      } else {
        setBillingMessage({ type: 'error', text: res.error?.message || 'Failed to cancel subscription.' });
      }
      // Refresh subscription data to reflect changes
      refreshSubscription();
    } catch (err: any) {
      setBillingMessage({ type: 'error', text: err.data?.error?.message || err.message || 'Network error.' });
    }
  };

  const handleResume = async () => {
    setBillingMessage(null);
    try {
      const res = await resumeSubscription();
      if (res.success) {
        setBillingMessage({ type: 'success', text: res.data?.message || 'Cancellation resumed.' });
      } else {
        setBillingMessage({ type: 'error', text: res.error?.message || 'Failed to resume subscription.' });
      }
      refreshSubscription();
    } catch (err: any) {
      setBillingMessage({ type: 'error', text: err.data?.error?.message || err.message || 'Network error.' });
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
            <button onClick={() => setActiveSection('account')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'account' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <User size={16} /> Account
            </button>
            <button onClick={() => setActiveSection('appearance')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'appearance' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <Monitor size={16} /> Appearance
            </button>
            <button onClick={() => setActiveSection('tracking')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'tracking' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <MonitorPlay size={16} /> Tracking
            </button>
            <button onClick={() => setActiveSection('billing')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'billing' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <CreditCard size={16} /> Billing
            </button>
            <button onClick={() => setActiveSection('export')} className={`flex items-center gap-3 px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'export' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <Download size={16} /> Export
            </button>
            <button onClick={() => setActiveSection('security')} className={`flex items-center justify-between px-3 py-2.5 font-medium rounded-2xl text-sm transition-colors ${activeSection === 'security' ? 'bg-primary/10 text-primary' : 'text-textMuted hover:bg-background'}`}>
              <div className="flex items-center gap-3"><Shield size={16} /> Security</div>
              <span className="text-[10px] uppercase bg-surface px-1.5 py-0.5 rounded">Soon</span>
            </button>
          </nav>
        </div>

        {/* Settings Content */}
        <div className="col-span-1 md:col-span-3 space-y-6">
          {activeSection === 'account' && (
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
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
                        className="px-3 py-1.5 bg-primary/10 text-primary font-medium rounded-2xl text-sm hover:bg-primary/20 transition-colors"
                      >
                        Change photo
                      </button>
                      <button
                        onClick={handleRemovePhoto}
                        disabled={!user?.profileImageUrl || isSavingPhoto}
                        className={`px-3 py-1.5 text-red-500 font-medium rounded-2xl text-sm border border-red-500/20 transition-colors ${(!user?.profileImageUrl || isSavingPhoto) ? 'opacity-50 cursor-not-allowed' : 'hover:bg-red-500/10'}`}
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
                  <div className="bg-surface border border-border/50 rounded-3xl shadow-lg w-full max-w-md p-6">
                    <h3 className="text-lg font-bold text-text mb-2">Change Profile Picture</h3>
                    <p className="text-sm text-textMuted mb-4">Enter a URL to your new profile picture.</p>
                    <form onSubmit={handleSavePhoto}>
                      <input
                        type="url"
                        value={photoUrlInput}
                        onChange={(e) => setPhotoUrlInput(e.target.value)}
                        placeholder="https://example.com/avatar.jpg"
                        className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none focus:border-primary mb-4"
                        required
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowPhotoModal(false)}
                          className="px-4 py-2 text-textMuted hover:text-text rounded-2xl text-sm transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isSavingPhoto}
                          className={`px-4 py-2 bg-text text-background font-black rounded-full shadow-sm hover:bg-text/80 text-sm transition-opacity ${isSavingPhoto ? 'opacity-50 cursor-not-allowed' : 'hover:bg-text/80'}`}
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
                    className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none opacity-80 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-1">Email Address</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    readOnly
                    className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none opacity-80 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-border/50">
                <h4 className="font-medium text-text text-sm mb-3">Authentication</h4>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-background border border-border/50 rounded-2xl">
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
                  <div className="mt-3 text-sm text-red-500 bg-red-500/10 p-3 rounded-2xl border border-red-500/20">
                    {linkError}
                  </div>
                )}

                {linkSuccess && (
                  <div className="mt-3 text-sm text-green-500 bg-green-500/10 p-3 rounded-2xl border border-green-500/20">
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
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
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
                    <input type="radio" name="theme" value="system" checked={theme === 'system'} onChange={() => setTheme('system')} className="w-4 h-4 text-primary focus:ring-primary border-border/50 bg-background" />
                    <span className="text-sm text-text font-medium">System</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="theme" value="light" checked={theme === 'light'} onChange={() => setTheme('light')} className="w-4 h-4 text-primary focus:ring-primary border-border/50 bg-background" />
                    <span className="text-sm text-text font-medium">Light</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="theme" value="dark" checked={theme === 'dark'} onChange={() => setTheme('dark')} className="w-4 h-4 text-primary focus:ring-primary border-border/50 bg-background" />
                    <span className="text-sm text-text font-medium">Dark</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
          )}

          {activeSection === 'tracking' && (
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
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
              <div className="pt-4 border-t border-border/50 flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Idle Timeout</h4>
                  <p className="text-xs text-textMuted mt-1">Time before a session is marked inactive.</p>
                </div>
                <select value={idleTimeoutMinutes} onChange={(e) => setIdleTimeoutMinutes(Number(e.target.value))} className="px-3 py-2 bg-background border border-border/50 rounded-2xl text-sm text-text">
                  <option value={5}>5 minutes</option>
                  <option value={10}>10 minutes</option>
                  <option value={15}>15 minutes</option>
                </select>
              </div>
              <div className="pt-4 border-t border-border/50 flex items-center justify-between">
                <div>
                  <h4 className="font-medium text-text text-sm">Enable Activity Tracking</h4>
                  <p className="text-xs text-textMuted mt-1">Record new coding sessions automatically.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={enableTracking} onChange={(e) => setEnableTracking(e.target.checked)} />
                  <div className="w-11 h-6 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>
              <div className="pt-4 border-t border-border/50 flex items-center justify-between">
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
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
              <h3 className="font-semibold text-text">Security</h3>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <h4 className="font-medium text-text text-sm">Password</h4>
                <p className="text-xs text-textMuted mt-1">Change your CodeStreak account password.</p>
              </div>

              {user?.authProvider === 'google' ? (
                <div className="bg-blue-500/10 text-blue-500 p-4 rounded-2xl border border-blue-500/20 text-sm">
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
                      className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-textMuted mb-1">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-textMuted mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-text focus:outline-none focus:border-primary"
                    />
                  </div>

                  {passwordMessage && (
                    <div className={`text-sm p-3 rounded-2xl border ${passwordMessage.type === 'success' ? 'text-green-500 bg-green-500/10 border-green-500/20' : 'text-red-500 bg-red-500/10 border-red-500/20'}`}>
                      {passwordMessage.text}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isChangingPassword}
                      className={`px-4 py-2 bg-text text-background font-black rounded-full shadow-sm hover:bg-text/80 text-sm transition-opacity ${isChangingPassword ? 'opacity-50 cursor-not-allowed' : 'hover:bg-text/80'}`}
                    >
                      {isChangingPassword ? 'Changing...' : 'Change Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
          )}

          {activeSection === 'billing' && (
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
              <h3 className="font-semibold text-text">Subscription & Billing</h3>
            </div>
            <div className="p-6">
              {loadingBilling ? (
                <div className="py-8 text-center text-textMuted animate-pulse">Loading subscription details...</div>
              ) : (
                <div className="space-y-8">
                  {subscription && (
                    <div className="bg-background border border-border/50 p-5 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-textMuted mb-1">Current Plan</p>
                          <div className="flex items-center gap-3 flex-wrap">
                            <h4 className="text-xl font-bold text-text">{subscription.plan.name}</h4>
                            <span className={`px-2 py-0.5 rounded text-[11px] font-medium uppercase border ${
                              subscription.status === 'ACTIVE'
                                ? 'bg-green-500/10 text-green-500 border-green-500/20'
                                : subscription.status === 'TRIALING'
                                ? 'bg-blue-500/10 text-blue-500 border-blue-500/20'
                                : subscription.status === 'CANCELLED' || subscription.status === 'HALTED'
                                ? 'bg-red-500/10 text-red-500 border-red-500/20'
                                : 'bg-surface text-textMuted border-border/50'
                            }`}>
                              {subscription.status}
                            </span>
                            {subscription.cancelAtPeriodEnd && (
                              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20 uppercase">
                                Cancels at period end
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-textMuted mt-1">₹{subscription.plan.price}/month</p>
                        </div>
                        <div className="text-right text-sm text-textMuted space-y-1">
                          <p>Source limit: {subscription.entitlements.sourceLimit}</p>
                          <p>History: {subscription.entitlements.historyDays === null ? 'Unlimited' : `${subscription.entitlements.historyDays} days`}</p>
                          {subscription.currentPeriodEnd && (
                            <p className="flex items-center gap-1 justify-end">
                              <Clock size={12} />
                              Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {subscription.status === 'ACTIVE' && subscription.plan.id !== 'FREE' && !subscription.cancelAtPeriodEnd && (
                          <button
                            onClick={() => setShowCancelModal(true)}
                            disabled={loadingBilling}
                            className="px-3 py-1.5 text-sm bg-red-500/10 text-red-500 border border-red-500/20 rounded-2xl hover:bg-red-500/20 transition-colors"
                          >
                            Cancel Subscription
                          </button>
                        )}
                        {subscription.cancelAtPeriodEnd && (
                          <button
                            onClick={handleResume}
                            disabled={loadingBilling}
                            className="px-3 py-1.5 text-sm bg-primary/10 text-primary border border-primary/20 rounded-2xl hover:bg-primary/20 transition-colors"
                          >
                            Resume Subscription
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <div>
                    <h4 className="font-medium text-text text-sm mb-4">Available Plans</h4>
                    {billingMessage && (
                      <div className={`mb-4 p-3 rounded-2xl text-sm border ${billingMessage.type === 'success' ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                        {billingMessage.text}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      {plans.map((p) => {
                        const isCurrent = subscription?.plan.id === p.id;
                        return (
                          <div key={p.id} className={`flex flex-col bg-background border ${isCurrent ? 'border-primary' : 'border-border/50'} rounded-2xl p-5 relative`}>
                            {isCurrent && (
                              <div className="absolute top-0 right-0 bg-primary text-white text-[10px] uppercase font-bold px-2 py-1 rounded-bl-lg rounded-tr-lg">
                                Active
                              </div>
                            )}
                            <h5 className="font-bold text-text text-lg">{p.name}</h5>
                            <div className="my-2 text-2xl font-bold text-text">
                              ₹{p.price}<span className="text-sm font-normal text-textMuted">/mo</span>
                            </div>
                            <div className="flex-1 text-sm text-textMuted space-y-2 mt-4 mb-6">
                              <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> {p.sourceLimit} sources</p>
                              <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> {p.historyDays === null ? 'Unlimited' : `${p.historyDays}-day`} history</p>
                              {p.features.advancedAnalytics && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> Advanced analytics</p>}
                              {p.features.csvExport && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> CSV export</p>}
                              {p.features.jsonExport && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> JSON export</p>}
                              {p.features.advancedInsights && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> Advanced insights</p>}
                              {p.features.customIntegrations && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> Custom integrations</p>}
                              {p.features.apiWebhooks && <p className="flex items-center gap-2"><Check size={14} className="text-primary" /> API &amp; Webhooks</p>}
                            </div>
                            {(() => {
                              const hasActivePaidSubscription = subscription?.status === 'ACTIVE' && subscription?.plan.id !== 'FREE';
                              const isCancellationScheduled = subscription?.cancelAtPeriodEnd === true;
                              const isDisabled = isCurrent || p.id === 'FREE' || checkoutLoadingId !== null || (hasActivePaidSubscription && isCancellationScheduled);

                              const handleButtonClick = () => {
                                if (hasActivePaidSubscription && p.id !== 'FREE') {
                                  handleChangePlan(p.id);
                                } else {
                                  handleSubscribe(p.id);
                                }
                              };

                              const buttonText = checkoutLoadingId === p.id
                                ? 'Loading...'
                                : isCurrent
                                  ? 'Current Plan'
                                  : p.id === 'FREE'
                                    ? 'Default'
                                    : hasActivePaidSubscription
                                      ? 'Change Plan'
                                      : 'Subscribe';

                              const buttonStyle = isCurrent || p.id === 'FREE' || (hasActivePaidSubscription && isCancellationScheduled)
                                ? 'bg-surface border border-border/50 text-textMuted cursor-default'
                                : 'bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20';

                              return (
                                <button
                                  disabled={isDisabled}
                                  onClick={handleButtonClick}
                                  className={`w-full py-2 rounded-2xl text-sm font-medium transition-colors ${buttonStyle} ${(checkoutLoadingId && checkoutLoadingId !== p.id) ? 'opacity-50' : ''}`}
                                >
                                  {buttonText}
                                </button>
                              );
                            })()}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Payment History */}
                  <div>
                    <h4 className="font-medium text-text text-sm mb-4">Payment History</h4>
                    {loadingPayments ? (
                      <div className="py-6 text-center text-textMuted animate-pulse">Loading payments...</div>
                    ) : paymentError ? (
                      <div className="p-3 rounded-2xl text-sm border bg-red-500/10 text-red-500 border-red-500/20">{paymentError}</div>
                    ) : payments.length === 0 ? (
                      <div className="py-6 text-center text-textMuted text-sm border border-border/50 rounded-2xl">No payments yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {payments.map((p) => (
                          <div key={p._id} className="flex items-center justify-between bg-background border border-border/50 rounded-2xl px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                p.status === 'SUCCESS' ? 'bg-green-500' :
                                p.status === 'FAILED' ? 'bg-red-500' :
                                p.status === 'REFUNDED' ? 'bg-amber-500' : 'bg-textMuted'
                              }`} />
                              <div>
                                <p className="text-sm font-medium text-text">
                                  ₹{p.amount.toFixed(2)} <span className="text-textMuted font-normal">{p.currency}</span>
                                </p>
                                {p.providerPaymentId && (
                                  <p className="text-xs text-textMuted font-mono">{p.providerPaymentId}</p>
                                )}
                              </div>
                            </div>
                            <div className="text-right">
                              <span className={`text-xs font-medium uppercase px-2 py-0.5 rounded border ${
                                p.status === 'SUCCESS' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                p.status === 'FAILED' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                p.status === 'REFUNDED' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                                'bg-surface text-textMuted border-border/50'
                              }`}>{p.status}</span>
                              <p className="text-xs text-textMuted mt-1">
                                {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                        {paymentPagination && paymentPagination.totalPages > 1 && (
                          <div className="flex items-center justify-between pt-2">
                            <button
                              disabled={paymentPage <= 1 || loadingPayments}
                              onClick={() => { const p = paymentPage - 1; setPaymentPage(p); fetchPayments(p); }}
                              className="px-3 py-1.5 text-sm bg-surface border border-border/50 rounded-2xl text-textMuted hover:bg-background disabled:opacity-40 transition-colors"
                            >
                              Previous
                            </button>
                            <span className="text-sm text-textMuted">
                              Page {paymentPage} of {paymentPagination.totalPages}
                            </span>
                            <button
                              disabled={paymentPage >= paymentPagination.totalPages || loadingPayments}
                              onClick={() => { const p = paymentPage + 1; setPaymentPage(p); fetchPayments(p); }}
                              className="px-3 py-1.5 text-sm bg-surface border border-border/50 rounded-2xl text-textMuted hover:bg-background disabled:opacity-40 transition-colors"
                            >
                              Next
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                </div>
              )}
            </div>
          </div>
          )}

          {activeSection === 'export' && (
          <div className="bg-surface border border-border/50 rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-border/50 bg-background/50">
              <h3 className="font-semibold text-text">Export Data</h3>
            </div>
            <div className="p-6 space-y-6">
              <div className="bg-background border border-border/50 p-4 rounded-2xl">
                <p className="text-sm text-textMuted">
                  Available history: <span className="font-semibold text-text">{subscription?.entitlements.historyDays === null ? 'Unlimited' : `${subscription?.entitlements.historyDays} days`}</span>
                </p>
                <p className="text-xs text-textMuted mt-1">
                  Based on your current {subscription?.plan.name || 'FREE'} plan.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-2">Format</label>
                  <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as any)} className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-sm text-text">
                    <option value="json">JSON</option>
                    <option value="csv">CSV</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-2">Source</label>
                  <select value={exportSource} onChange={(e) => setExportSource(e.target.value as any)} className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-sm text-text">
                    <option value="ALL">All Sources</option>
                    <option value="VS_CODE">VS Code</option>
                    <option value="GITHUB">GitHub</option>
                    <option value="LEETCODE">LeetCode</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-2">From Date (Optional)</label>
                  <input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-sm text-text" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-textMuted mb-2">To Date (Optional)</label>
                  <input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} className="w-full px-3 py-2 bg-background border border-border/50 rounded-2xl text-sm text-text" />
                </div>
              </div>

              {exportMessage && (
                <div className={`p-3 rounded-2xl text-sm border ${exportMessage.type === 'success' ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
                  {exportMessage.text}
                </div>
              )}

              <button
                onClick={handleExport}
                disabled={isExporting}
                className={`w-full md:w-auto px-6 py-2.5 bg-text text-background font-black rounded-full shadow-sm hover:bg-text/80 transition-opacity ${isExporting ? 'opacity-50 cursor-not-allowed' : 'hover:bg-text/80'}`}
              >
                {isExporting ? 'Exporting...' : 'Export Data'}
              </button>
            </div>
          </div>
          )}

{showCancelModal && (
  <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50">
    <div className="bg-surface rounded-2xl p-6 max-w-md w-full">
      <h3 className="font-medium text-lg mb-4">Confirm Cancellation</h3>
      <p className="mb-4">Are you sure you want to cancel your subscription? You will retain access until the end of the current billing cycle.</p>
      <div className="flex justify-end space-x-3">
        <button onClick={() => setShowCancelModal(false)} className="px-4 py-2 bg-gray-200 text-gray-800 rounded">Back</button>
        <button onClick={async () => { await handleCancel(); setShowCancelModal(false); }} disabled={loadingBilling} className="px-4 py-2 bg-red-500 text-white rounded">Confirm Cancel</button>
      </div>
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
              className={`flex items-center gap-2 px-6 py-2.5 bg-text text-background font-black rounded-full shadow-sm hover:bg-text/80 transition-opacity ${(!hasChanges || isSaving) ? 'opacity-50 cursor-not-allowed' : 'hover:bg-text/80'}`}
            >
              <Save size={16} /> {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
