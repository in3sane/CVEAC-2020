import AsyncStorage from "@react-native-async-storage/async-storage";
import { notifyAuth } from "./auth-state";

const DEVICE_ID_KEY = "opisai_device_id";
const SESSION_TOKEN_KEY = "opisai_session_token";
const USER_KEY = "opisai_user";

function genId(): string {
  const s = () => Math.random().toString(36).slice(2, 10);
  return `${s()}${s()}-${Date.now().toString(36)}`;
}

export async function getDeviceId(): Promise<string> {
  let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = genId();
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export async function getSessionToken(): Promise<string | null> {
  return AsyncStorage.getItem(SESSION_TOKEN_KEY);
}
export async function setSessionToken(t: string | null) {
  if (t) await AsyncStorage.setItem(SESSION_TOKEN_KEY, t);
  else await AsyncStorage.removeItem(SESSION_TOKEN_KEY);
}

export type AuthUser = { user_id: string; email: string; name: string; picture?: string };

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}
export async function setStoredUser(u: AuthUser | null) {
  if (u) await AsyncStorage.setItem(USER_KEY, JSON.stringify(u));
  else await AsyncStorage.removeItem(USER_KEY);
}

export const API = (process.env.EXPO_PUBLIC_BACKEND_URL || "") + "/api";

async function authHeaders(): Promise<Record<string, string>> {
  const t = await getSessionToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Active identity sent to legacy device_id-based endpoints. */
export async function getIdentity(): Promise<string> {
  const u = await getStoredUser();
  if (u) return u.user_id;
  return getDeviceId();
}

export type Usage = {
  device_id: string;
  count: number;
  free_limit: number;
  is_premium: boolean;
  remaining: number;
};

export type HistoryItem = {
  id: string;
  device_id: string;
  ad_type: string;
  style: string;
  title: string;
  details: string;
  text: string;
  created_at: string;
};

export type GenerateInput = {
  device_id: string;
  ad_type: string;
  style: string;
  title: string;
  details: string;
  structured?: Record<string, unknown>;
  language?: string;
};

export async function fetchUsage(id: string): Promise<Usage> {
  const res = await fetch(`${API}/usage/${id}`, { credentials: "include" });
  if (!res.ok) throw new Error("Greška pri dohvaćanju podataka.");
  return res.json();
}

export async function generateDescription(
  input: GenerateInput,
): Promise<{ text: string; item: HistoryItem; usage: Usage }> {
  const res = await fetch(`${API}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err: any = new Error(data.detail || "Greška pri generiranju opisa.");
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchHistory(id: string): Promise<HistoryItem[]> {
  const res = await fetch(`${API}/history/${id}`, { credentials: "include" });
  if (!res.ok) throw new Error("Greška pri dohvaćanju povijesti.");
  return res.json();
}

export async function unlockPremium(id: string) {
  const res = await fetch(`${API}/unlock-premium/${id}`, { method: "POST", credentials: "include" });
  if (!res.ok) throw new Error("Greška pri kupnji.");
  return res.json() as Promise<{ success: boolean; is_premium: boolean }>;
}

export async function startStripeCheckout(originUrl: string): Promise<{ url: string; session_id: string }> {
  const res = await fetch(`${API}/payments/stripe/checkout`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ origin_url: originUrl }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.detail || "Stripe greška.");
  }
  return res.json();
}

export async function pollStripeStatus(sessionId: string) {
  const res = await fetch(`${API}/payments/stripe/status/${sessionId}`, {
    credentials: "include",
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error("Stripe status greška.");
  return res.json() as Promise<{ status: string; payment_status: string; is_premium: boolean }>;
}

export async function startPaypalCheckout(originUrl: string): Promise<{ url: string; order_id: string }> {
  const res = await fetch(`${API}/payments/paypal/create-order`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ origin_url: originUrl }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.detail || "PayPal greška.");
  }
  return res.json();
}

export async function capturePaypal(orderId: string) {
  const res = await fetch(`${API}/payments/paypal/capture/${orderId}`, {
    method: "POST",
    credentials: "include",
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.detail || "PayPal capture greška.");
  }
  return res.json() as Promise<{ status: string; is_premium: boolean }>;
}

export async function exchangeSessionId(sessionId: string, deviceId: string): Promise<AuthUser> {
  const res = await fetch(`${API}/auth/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ session_id: sessionId, device_id: deviceId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || "Prijava nije uspjela.");
  }
  const data = await res.json();
  await setSessionToken(data.session_token);
  await setStoredUser(data.user);
  notifyAuth(true);
  return data.user;
}

export async function authMe(): Promise<AuthUser | null> {
  const headers = await authHeaders();
  const res = await fetch(`${API}/auth/me`, { credentials: "include", headers });
  if (!res.ok) return null;
  return res.json();
}

export async function logout() {
  try {
    await fetch(`${API}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: await authHeaders(),
    });
  } catch {}
  await setSessionToken(null);
  await setStoredUser(null);
  notifyAuth(false);
}
