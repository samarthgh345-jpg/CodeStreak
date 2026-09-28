import { z } from 'zod';

// ─── Registration ─────────────────────────────────────────────────────────────

export const registerSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .max(255, 'Email cannot exceed 255 characters')
    .email('Email must be a valid email address'),

  password: z
    .string({ required_error: 'Password is required' })
    .max(1024, 'Password cannot exceed 1024 characters') // bcrypt has a 72-byte limit, safe to cap input string size
    .min(8, 'Password must be at least 8 characters'),

  displayName: z
    .string()
    .trim()
    .max(100, 'Display name must be 100 characters or fewer')
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

// ─── Login ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .max(255, 'Email cannot exceed 255 characters')
    .email('Email must be a valid email address'),

  password: z
    .string({ required_error: 'Password is required' })
    .max(1024, 'Password cannot exceed 1024 characters')
    .min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ─── Change Password ──────────────────────────────────────────────────────────

export const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Current password is required' }),
  newPassword: z
    .string({ required_error: 'New password is required' })
    .max(1024, 'Password cannot exceed 1024 characters')
    .min(8, 'Password must be at least 8 characters'),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;


// ─── Google Login ─────────────────────────────────────────────────────────────

export const googleLoginSchema = z.object({
  credential: z.string({ required_error: 'Google credential is required' }),
});

export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;

// ─── Preferences ─────────────────────────────────────────────────────────────

export const preferencesSchema = z.object({
  strictStreakMode: z.boolean().optional(),
  idleTimeoutMinutes: z.union([z.literal(5), z.literal(10), z.literal(15)]).optional(),
  enableTracking: z.boolean().optional(),
  autoSync: z.boolean().optional(),
  theme: z.enum(['system', 'light', 'dark']).optional(),
}).strict('Unknown preference field provided');

export type PreferencesInput = z.infer<typeof preferencesSchema>;

// ─── Profile ─────────────────────────────────────────────────────────────

export const profileSchema = z.object({
  profileImageUrl: z.string().url('Must be a valid URL').max(2048, 'URL cannot exceed 2048 characters').nullable().optional(),
}).strict('Unknown profile field provided');

export type ProfileInput = z.infer<typeof profileSchema>;
