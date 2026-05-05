import { Stack, useRouter, useSegments } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Platform, View, ActivityIndicator } from "react-native";
import * as React from "react";
import { exchangeSessionId, getDeviceId, getStoredUser, authMe, setStoredUser } from "../src/api";
import { registerAuthListener } from "../src/auth-state";

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const [authChecked, setAuthChecked] = React.useState(false);
  const [authed, setAuthed] = React.useState(false);

  // Synchronous detection of session_id in URL hash (web OAuth callback)
  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  React.useEffect(() => {
    (async () => {
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const hash = window.location.hash || "";
        const m = hash.match(/session_id=([^&]+)/);
        if (m) {
          try {
            const deviceId = await getDeviceId();
            await exchangeSessionId(decodeURIComponent(m[1]), deviceId);
            window.history.replaceState({}, "", window.location.pathname);
            setAuthed(true);
            setAuthChecked(true);
            router.replace("/");
            return;
          } catch {
            setAuthed(false);
            setAuthChecked(true);
            router.replace("/login");
            return;
          }
        }
      }
      // Verify existing session via /auth/me
      const cached = await getStoredUser();
      if (cached) {
        const me = await authMe();
        if (me) {
          await setStoredUser(me);
          setAuthed(true);
        } else {
          await setStoredUser(null);
          setAuthed(false);
        }
      } else {
        setAuthed(false);
      }
      setAuthChecked(true);
    })();
  }, [router]);

  // Subscribe to auth changes from logout/login
  React.useEffect(() => {
    registerAuthListener((v) => setAuthed(v));
    return () => registerAuthListener(null);
  }, []);

  // Enforce mandatory login: redirect to /login if not authenticated
  React.useEffect(() => {
    if (!authChecked) return;
    const inLogin = segments[0] === "login";
    if (!authed && !inLogin) {
      router.replace("/login");
    } else if (authed && inLogin) {
      router.replace("/");
    }
  }, [authChecked, authed, segments, router]);

  if (!authChecked) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" }}>
        <ActivityIndicator color="#2563EB" size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#FFFFFF" } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="result" />
        <Stack.Screen name="history" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="tools" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="calendar" />
      </Stack>
    </SafeAreaProvider>
  );
}
