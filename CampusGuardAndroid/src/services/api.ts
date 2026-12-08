import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'campusguard.jwt';
const BASE_URL_KEY = 'campusguard.api_url';
export const DEFAULT_API_BASE_URL = 'https://gxlhfghtlguqaqmscnxg.supabase.co/functions/v1/campusguard-api';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_oRrwMy3PeaJzIwp8qF642g_332ThrOa';

let cachedToken: string | null = null;
let cachedBaseUrl: string = DEFAULT_API_BASE_URL;

export async function initApiConfig(): Promise<{ token: string | null; baseUrl: string }> {
  const [token, url] = await Promise.all([
    AsyncStorage.getItem(TOKEN_KEY),
    AsyncStorage.getItem(BASE_URL_KEY),
  ]);
  cachedToken = token;
  if (url && url !== 'http://10.0.2.2:4000/api') {
    cachedBaseUrl = url;
  }
  return { token: cachedToken, baseUrl: cachedBaseUrl };
}

export async function setAuthToken(token: string | null) {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

export function getAuthToken(): string | null {
  return cachedToken;
}

export async function setApiBaseUrl(url: string) {
  const cleaned = url.trim().replace(/\/+$/, '');
  cachedBaseUrl = cleaned || DEFAULT_API_BASE_URL;
  await AsyncStorage.setItem(BASE_URL_KEY, cachedBaseUrl);
}

export function getApiBaseUrl(): string {
  return cachedBaseUrl;
}

export class ApiError extends Error {
  status: number;
  offline: boolean;
  constructor(message: string, status = 0, offline = false) {
    super(message);
    this.status = status;
    this.offline = offline;
  }
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: any; timeoutMs?: number } = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 10000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (cachedBaseUrl.includes('supabase.co')) {
      headers.apikey = SUPABASE_PUBLISHABLE_KEY;
    }
    if (cachedToken) {
      headers.Authorization = `Bearer ${cachedToken}`;
    }
    const res = await fetch(`${cachedBaseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      throw new ApiError(json?.error || `Request failed (${res.status})`, res.status, false);
    }
    return json as T;
  } catch (err: any) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(err?.message || 'Backend unreachable', 0, true);
  } finally {
    clearTimeout(timeout);
  }
}
