import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";

// Configure how notifications behave when app is foregrounded
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let permissionRequested = false;

export async function ensureNotificationsPermission(): Promise<boolean> {
  try {
    if (Platform.OS === "web") return false;
    if (!Device.isDevice) return false;

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== "granted" && !permissionRequested) {
      permissionRequested = true;
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") return false;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("reservations", {
        name: "Rezervacije",
        importance: Notifications.AndroidImportance.HIGH,
        sound: "default",
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#2563EB",
      });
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
 * Returns notification id (or null when not scheduled / already passed / no perms).
 */
export async function scheduleReminder(input: ReminderInput): Promise<string | null> {
  try {
    if (Platform.OS === "web") return null;
    const ok = await ensureNotificationsPermission();
    if (!ok) return null;

    const [y, m, d] = input.dateStr.split("-").map(Number);
    const fireAt = new Date(y, m - 1, d, input.hour, input.minute ?? 0, 0, 0);
    if (fireAt.getTime() <= Date.now() + 5000) {
      // Skip past/near-past notifications
      return null;
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        sound: "default",
        priority: Notifications.AndroidNotificationPriority.HIGH,
      } as any,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: "reservations",
      } as any,
    });
    return id;
  } catch {
    return null;
  }
}

export async function cancelReminders(ids: (string | null | undefined)[]): Promise<void> {
  for (const id of ids) {
    if (!id) continue;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      /* ignore */
    }
  }
}

export async function cancelAllReminders(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* ignore */
  }
}

export async function getScheduledCount(): Promise<number> {
  try {
    const list = await Notifications.getAllScheduledNotificationsAsync();
    return list.length;
  } catch {
    return 0;
  }
}

/** Send a quick test notification to fire ~5 seconds later. */
export async function sendTestNotification(): Promise<boolean> {
  try {
    if (Platform.OS === "web") return false;
    const ok = await ensureNotificationsPermission();
    if (!ok) return false;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "🔔 StayBoost AI — test podsjetnika",
        body: "Podsjetnici rade! Ovako ćeš dobiti obavijest prije dolaska gosta.",
        sound: "default",
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
        channelId: "reservations",
      } as any,
    });
    return true;
  } catch {
    return false;
  }
}
