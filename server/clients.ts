import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';

let cachedSupabaseAdmin: SupabaseClient | null = null;
let cachedGemini: GoogleGenAI | null = null;

export function isSupabaseServerConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export type SupabaseKeyRole =
  | 'service_role'
  | 'secret'
  | 'anon'
  | 'publishable'
  | 'unknown'
  | 'missing';

/**
 * Inspects SUPABASE_SERVICE_ROLE_KEY format/JWT role claim strictly in memory
 * to diagnose permission errors without ever exposing or logging the key.
 */
export function describeSupabaseKeyRole(): SupabaseKeyRole {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  if (!key) return 'missing';
  if (key.startsWith('sb_secret_')) return 'secret';
  if (key.startsWith('sb_publishable_')) return 'publishable';
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString('utf8')
      ) as { role?: unknown };
      if (payload.role === 'service_role') return 'service_role';
      if (payload.role === 'anon') return 'anon';
    } catch {
      return 'unknown';
    }
  }
  return 'unknown';
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) return null;
  if (cachedSupabaseAdmin) return cachedSupabaseAdmin;

  cachedSupabaseAdmin = createClient(
    process.env.SUPABASE_URL!.trim(),
    process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
  return cachedSupabaseAdmin;
}

export function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (cachedGemini) return cachedGemini;

  cachedGemini = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedGemini;
}

/**
 * Publishes a Realtime Broadcast event over HTTPS via Supabase Realtime REST
 * without holding an open WebSocket per request. Errors are swallowed safely
 * after PostgreSQL persistence so the HTTP response still reflects saved state.
 */
export async function broadcastToChannel(
  topic: string,
  event: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (!admin) return false;
  try {
    const channel = admin.channel(topic);
    const result = await channel.httpSend(event, payload);
    return result.success !== false;
  } catch {
    return false;
  }
}
