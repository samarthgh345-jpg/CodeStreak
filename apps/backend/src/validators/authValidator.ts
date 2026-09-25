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

