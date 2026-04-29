import AsyncStorage from "@react-native-async-storage/async-storage";

const DEVICE_ID_KEY = "opisai_device_id";

function genId(): string {
  // Simple uuid-ish without external deps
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

export const API = (process.env.EXPO_PUBLIC_BACKEND_URL || "") + "/api";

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

export async function fetchUsage(deviceId: string): Promise<Usage> {
  const res = await fetch(`${API}/usage/${deviceId}`);
  if (!res.ok) throw new Error("Greška pri dohvaćanju podataka.");
  return res.json();
}

export async function generateDescription(input: {
  device_id: string;
  ad_type: string;
  style: string;
  title: string;
  details: string;
}): Promise<{ text: string; item: HistoryItem; usage: Usage }> {
  const res = await fetch(`${API}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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

export async function fetchHistory(deviceId: string): Promise<HistoryItem[]> {
  const res = await fetch(`${API}/history/${deviceId}`);
  if (!res.ok) throw new Error("Greška pri dohvaćanju povijesti.");
  return res.json();
}

export async function unlockPremium(deviceId: string): Promise<{ success: boolean; is_premium: boolean }> {
  const res = await fetch(`${API}/unlock-premium/${deviceId}`, { method: "POST" });
  if (!res.ok) throw new Error("Greška pri kupnji.");
  return res.json();
}
