import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { exchangeSessionId, getDeviceId, getStoredUser } from "../src/api";

WebBrowser.maybeCompleteAuthSession();

export default function Login() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const existing = await getStoredUser();
      if (existing) {
        router.replace("/");
        return;
      }
      // Web OAuth callback (session_id in URL hash)
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const hash = window.location.hash || "";
        const m = hash.match(/session_id=([^&]+)/);
        if (m) {
          setLoading(true);
          try {
            const deviceId = await getDeviceId();
            await exchangeSessionId(decodeURIComponent(m[1]), deviceId);
            window.history.replaceState({}, "", window.location.pathname);
            router.replace("/");
          } catch (e: any) {
            Alert.alert("Greška", e?.message || "Prijava nije uspjela.");
          } finally {
            setLoading(false);
          }
        }
      }
    })();
  }, [router]);

  const handleGoogleLogin = async () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const redirectUrl = window.location.origin + "/login";
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
      return;
    }

    // Native: open in-app browser and capture redirect via HTTPS preview URL
    // (Emergent auth requires an HTTPS redirect; custom schemes like exp:// / opisai:// are rejected)
    setLoading(true);
    try {
      const webBase = process.env.EXPO_PUBLIC_BACKEND_URL || "";
      if (!webBase) {
        Alert.alert("Greška", "Nedostaje EXPO_PUBLIC_BACKEND_URL u .env-u.");
        return;
      }
      const redirectUrl = `${webBase}/login`;
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      if (result.type === "success" && result.url) {
        const match = result.url.match(/session_id=([^&#]+)/);
        if (!match) {
          Alert.alert("Greška", "Nije pronađen session_id u odgovoru.");
          return;
        }
        const deviceId = await getDeviceId();
        await exchangeSessionId(decodeURIComponent(match[1]), deviceId);
        router.replace("/");
      } else if (result.type === "cancel" || result.type === "dismiss") {
        // user closed browser; no-op
      }
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "Prijava nije uspjela.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.logoWrap}>
        <View style={styles.logoBox}>
          <Ionicons name="sparkles" size={36} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>OpisAI</Text>
        <Text style={styles.subtitle}>AI generator oglasa za hrvatsko tržište</Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.h2}>Dobro došli</Text>
        <Text style={styles.p}>
          Prijavite se Google računom kako biste sinkronizirali opise i povijest na svim uređajima.
        </Text>

        <TouchableOpacity
          style={styles.googleBtn}
          onPress={handleGoogleLogin}
          disabled={loading}
          testID="google-login-btn"
        >
          {loading ? (
            <ActivityIndicator color="#0F172A" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color="#0F172A" />
              <Text style={styles.googleText}>Prijava preko Google-a</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          Prijavom prihvaćate uvjete korištenja i pravila privatnosti.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 28 },
  logoWrap: { alignItems: "center", marginBottom: 40 },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 24,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    shadowColor: "#2563EB",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  title: { fontSize: 32, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: "#64748B", marginTop: 6, textAlign: "center" },
  body: { flex: 1 },
  h2: { fontSize: 22, fontWeight: "700", color: "#0F172A", marginBottom: 8 },
  p: { fontSize: 14, color: "#64748B", lineHeight: 22, marginBottom: 24 },
  googleBtn: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderWidth: 1.5,
    paddingVertical: 16,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  googleText: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  disclaimer: { fontSize: 11, color: "#94A3B8", textAlign: "center", marginTop: "auto" },
});
