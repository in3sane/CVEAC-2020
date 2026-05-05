import { Platform } from "react-native";
import Constants from "expo-constants";

// ----------------- Expo Go detection -----------------
// Android push / scheduled notifications are NOT supported in Expo Go (SDK 53+).
// We detect Expo Go and turn the whole module into safe no-ops to avoid crashes.
function isExpoGo(): boolean {
  try {
    // Constants.appOwnership === "expo" → running inside Expo Go
    // In development build / production build it's "standalone" or undefined
    if ((Constants as any).appOwnership === "expo") return true;
    const exec = (Constants as any).executionEnvironment;
    if (exec === "storeClient") return true;
    return false;
  } catch {
    return false;
  }
}

const EXPO_GO = isExpoGo();
const WEB = Platform.OS === "web";
const SUPPORTED = !EXPO_GO && !WEB;

// Cached lazy module (loaded only on real builds)
let _notif: any = null;
let _device: any = null;

async function loadNotif(): Promise<any | null> {
  if (!SUPPORTED) return null;
  if (_notif) return _notif;
  try {
    _notif = await import("expo-notifications");
    try {
      // Configure handler ONCE
      _notif.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    } catch {
      /* ignore */
    }
    return _notif;
  } catch {
    return null;
  }
}

async function loadDevice(): Promise<any | null> {
  if (!SUPPORTED) return null;
  if (_device) return _device;
  try {
    _device = await import("expo-device");
    return _device;
  } catch {
    return null;
  }
}

// ----------------- Public API -----------------
export function notificationsSupported(): boolean {
  return SUPPORTED;
}

export function isRunningInExpoGo(): boolean {
  return EXPO_GO;
}

export const NOT_SUPPORTED_MESSAGE =
  "Podsjetnici nisu dostupni u Expo Go. Radit će u produkcijskoj verziji aplikacije.";

let permissionRequested = false;

export async function ensureNotificationsPermission(): Promise<boolean> {
  try {
    if (!SUPPORTED) return false;
    const Notifications = await loadNotif();
    if (!Notifications) return false;
    const Device = await loadDevice();
    if (Device && Device.isDevice === false) return false;

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== "granted" && !permissionRequested) {
      permissionRequested = true;
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") return false;

    if (Platform.OS === "android") {
      try {
        await Notifications.setNotificationChannelAsync("reservations", {
          name: "Rezervacije",
          importance: Notifications.AndroidImportance?.HIGH ?? 4,
          sound: "default",
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#2563EB",
        });
      } catch {
        /* ignore */
      }
    }
    return true;
  } catch {
    return false;
  }
}

type ReminderInput = {
  title: string;
  body: string;
  /** YYYY-MM-DD (in local time) */
  dateStr: string;
  /** 0-23 hour to fire at */
  hour: number;
  minute?: number;
};

/**
 * Schedule a single local notification at a specific local time.
 * Returns notification id (or null when not scheduled).
 * Safely returns null in Expo Go / web.
 */
export async function scheduleReminder(input: ReminderInput): Promise<string | null> {
  try {
    if (!SUPPORTED) return null;
    const ok = await ensureNotificationsPermission();
    if (!ok) return null;
    const Notifications = await loadNotif();
    if (!Notifications) return null;

    const [y, m, d] = input.dateStr.split("-").map(Number);
    const fireAt = new Date(y, m - 1, d, input.hour, input.minute ?? 0, 0, 0);
    if (fireAt.getTime() <= Date.now() + 5000) {
      return null;
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        sound: "default",
        priority: Notifications.AndroidNotificationPriority?.HIGH,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.DATE ?? "date",
        date: fireAt,
        channelId: "reservations",
      },
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelReminders(ids: (string | null | undefined)[]): Promise<void> {
  try {
    if (!SUPPORTED) return;
    const Notifications = await loadNotif();
    if (!Notifications) return;
    for (const id of ids) {
      if (!id) continue;
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

export async function cancelAllReminders(): Promise<void> {
  try {
    if (!SUPPORTED) return;
    const Notifications = await loadNotif();
    if (!Notifications) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* ignore */
  }
}

export async function getScheduledCount(): Promise<number> {
  try {
    if (!SUPPORTED) return 0;
    const Notifications = await loadNotif();
    if (!Notifications) return 0;
    const list = await Notifications.getAllScheduledNotificationsAsync();
    return list.length;
  } catch {
    return 0;
  }
}

/** Send a quick test notification to fire ~5 seconds later. Returns false in Expo Go. */
export async function sendTestNotification(): Promise<boolean> {
  try {
    if (!SUPPORTED) return false;
    const ok = await ensureNotificationsPermission();
    if (!ok) return false;
    const Notifications = await loadNotif();
    if (!Notifications) return false;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "🔔 StayBoost AI — test podsjetnika",
        body: "Podsjetnici rade! Ovako ćeš dobiti obavijest prije dolaska gosta.",
        sound: "default",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.TIME_INTERVAL ?? "timeInterval",
        seconds: 5,
        channelId: "reservations",
      },
    });
    return true;
  } catch {
    return false;
  }
}
