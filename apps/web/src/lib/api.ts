const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('codestreak.auth.token');

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  let data;
  try {
    data = await response.json();
  } catch (err) {
    data = null;
  }

  if (!response.ok) {
    throw { status: response.status, data };
  }

  return data;
}

export async function getActivities(params?: {
  page?: number;
  limit?: number;
  source?: string;
  startDate?: string;
  endDate?: string;
}) {
  const urlParams = new URLSearchParams();
  if (params?.page) urlParams.append('page', params.page.toString());
  if (params?.limit) urlParams.append('limit', params.limit.toString());
  if (params?.source && params.source !== 'ALL') urlParams.append('source', params.source);
  if (params?.startDate) urlParams.append('startDate', params.startDate);
  if (params?.endDate) urlParams.append('endDate', params.endDate);

  const query = urlParams.toString();
  const endpoint = query ? `/api/activity?${query}` : '/api/activity';

  return apiFetch(endpoint);
}

export async function getUnifiedAnalytics(params?: {
  source?: string;
  startDate?: string;
  endDate?: string;
}) {
  const urlParams = new URLSearchParams();
  if (params?.source && params.source !== 'ALL') urlParams.append('source', params.source);
  if (params?.startDate) urlParams.append('startDate', params.startDate);
  if (params?.endDate) urlParams.append('endDate', params.endDate);

  const query = urlParams.toString();
  const endpoint = query ? `/api/analytics?${query}` : '/api/analytics';

  return apiFetch(endpoint);
}

export async function getProjects(params?: {
  page?: number;
  limit?: number;
  source?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
}) {
  const urlParams = new URLSearchParams();
  if (params?.page) urlParams.append('page', params.page.toString());
  if (params?.limit) urlParams.append('limit', params.limit.toString());
  if (params?.source && params.source !== 'ALL') urlParams.append('source', params.source);
  if (params?.startDate) urlParams.append('startDate', params.startDate);
  if (params?.endDate) urlParams.append('endDate', params.endDate);
  if (params?.search) urlParams.append('search', params.search);

  const query = urlParams.toString();
  const endpoint = query ? `/api/projects?${query}` : '/api/projects';

  return apiFetch(endpoint);
}

export async function googleLogin(credential: string) {
  return apiFetch('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
}

export async function linkGoogleAccount(credential: string) {
  return apiFetch('/api/auth/google/link', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
}

export async function updatePreferences(preferences: any) {
  return apiFetch('/api/auth/me/preferences', {
    method: 'PATCH',
    body: JSON.stringify(preferences),
  });
}

export async function changePassword(data: { currentPassword: string; newPassword: string }) {
  return apiFetch('/api/auth/me/password', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateProfile(data: { profileImageUrl: string | null }) {
  return apiFetch('/api/auth/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getSubscription() {
  return apiFetch('/api/subscription');
}

export async function getSubscriptionPlans() {
  return apiFetch('/api/subscription/plans');
}

export async function createRazorpaySubscription(plan: string) {
  return apiFetch('/api/subscription/razorpay/create', {
    method: 'POST',
    body: JSON.stringify({ plan }),
  });
}

// Cancel the user's active subscription (schedules cancellation at period end)
export async function cancelSubscription() {
  return apiFetch('/api/subscription/cancel', {
    method: 'POST',
  });
}

// Resume a scheduled cancellation
export async function resumeSubscription() {
  return apiFetch('/api/subscription/resume', {
    method: 'POST',
  });
}

// Get payment history with pagination
export async function getPaymentHistory(params?: { page?: number; limit?: number }) {
  const urlParams = new URLSearchParams();
  if (params?.page) urlParams.append('page', params.page.toString());
  if (params?.limit) urlParams.append('limit', params.limit.toString());
  const query = urlParams.toString();
  const endpoint = query ? `/api/subscription/payments?${query}` : '/api/subscription/payments';
  return apiFetch(endpoint);
}

export async function changePlan(planId: string) {
  return apiFetch('/api/subscription/change-plan', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
}
