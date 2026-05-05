import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Animated,
  Easing,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { exchangeSessionId, getDeviceId, getStoredUser } from "../src/api";

WebBrowser.maybeCompleteAuthSession();

const FEATURES = [
  { icon: "sparkles" as const, title: "AI u 5 sekundi", desc: "Naslov + opis spreman za objavu", color: "#2563EB" },
  { icon: "grid" as const, title: "Bez tipkanja", desc: "Klikneš broj soba, sadržaje — gotovo", color: "#10B981" },
  { icon: "flame" as const, title: "Smart Templates", desc: "1 klik = obiteljski, luksuz, romantika...", color: "#F59E0B" },
  { icon: "language" as const, title: "7 jezika 🌍", desc: "Hrvatski, engleski, njemački, talijanski, slovenski, francuski, španjolski", color: "#8B5CF6" },
];

export default function Login() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  // Animated orbs
  const orbA = useRef(new Animated.Value(0)).current;
  const orbB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: 4500, delay, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
          Animated.timing(v, { toValue: 0, duration: 4500, useNativeDriver: true, easing: Easing.inOut(Easing.ease) }),
        ]),
      );
    loop(orbA, 0).start();
    loop(orbB, 1200).start();
  }, [orbA, orbB]);

  useEffect(() => {
    (async () => {
      const existing = await getStoredUser();
      if (existing) {
        router.replace("/");
        return;
      }
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const nativeTarget = params.get("native");
        const hash = window.location.hash || "";
        const m = hash.match(/session_id=([^&]+)/);
        if (m) {
          if (nativeTarget) {
            const sep = nativeTarget.includes("#") ? "&" : "#";
            window.location.href = `${nativeTarget}${sep}session_id=${m[1]}`;
            return;
          }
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
    setLoading(true);
    try {
      const webBase = process.env.EXPO_PUBLIC_BACKEND_URL || "";
      if (!webBase) {
        Alert.alert("Greška", "Nedostaje EXPO_PUBLIC_BACKEND_URL u .env-u.");
        return;
      }
      const nativeTarget = Linking.createURL("auth-callback");
      const bouncePad = `${webBase}/login?native=${encodeURIComponent(nativeTarget)}`;
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(bouncePad)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, nativeTarget);
      if (result.type === "success" && result.url) {
        const match = result.url.match(/session_id=([^&#]+)/);
        if (!match) {
          Alert.alert("Greška", "Nije pronađen session_id.");
          return;
        }
        const deviceId = await getDeviceId();
        await exchangeSessionId(decodeURIComponent(match[1]), deviceId);
        router.replace("/");
      }
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "Prijava nije uspjela.");
    } finally {
      setLoading(false);
    }
  };

  const orbAStyle = {
    transform: [
      { translateX: orbA.interpolate({ inputRange: [0, 1], outputRange: [-30, 40] }) },
      { translateY: orbA.interpolate({ inputRange: [0, 1], outputRange: [-20, 30] }) },
      { scale: orbA.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) },
    ],
  };
  const orbBStyle = {
    transform: [
      { translateX: orbB.interpolate({ inputRange: [0, 1], outputRange: [20, -40] }) },
      { translateY: orbB.interpolate({ inputRange: [0, 1], outputRange: [30, -20] }) },
      { scale: orbB.interpolate({ inputRange: [0, 1], outputRange: [1.1, 0.9] }) },
    ],
  };

  return (
    <View style={styles.container}>
      {/* Animated gradient-like orbs behind content */}
      <Animated.View style={[styles.orb, styles.orbBlue, orbAStyle]} />
      <Animated.View style={[styles.orb, styles.orbPurple, orbBStyle]} />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.logoBox}>
            <Ionicons name="sparkles" size={34} color="#FFFFFF" />
          </View>
          <Text style={styles.brand}>StayBoost AI</Text>
        <View style={styles.flagRow}>
          <Text style={styles.flag}>🇭🇷</Text>
          <Text style={styles.flagText}>Za hrvatsko tržište</Text>
        </View>
        <Text style={styles.headline}>
          Više rezervacija.{"\n"}
          <Text style={styles.headlineAccent}>Manje pisanja.</Text>
        </Text>
        <Text style={styles.tagline}>
          AI alat za iznajmljivače apartmana, vila i kuća za odmor — opisi, odgovori, naslovi i hashtagovi u 5 sekundi.
        </Text>
        </View>

        {/* Stats strip */}
        <View style={styles.statsStrip}>
          <View style={styles.statItem}>
            <Text style={styles.statNum}>5s</Text>
            <Text style={styles.statLabel}>vrijeme izrade</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNum}>7</Text>
            <Text style={styles.statLabel}>stilova pisanja</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNum}>25+</Text>
            <Text style={styles.statLabel}>sadržaja</Text>
          </View>
        </View>

        {/* Features */}
        <View style={styles.featuresGrid}>
          {FEATURES.map((f) => (
            <View key={f.title} style={styles.featureCard}>
              <View style={[styles.featureIcon, { backgroundColor: f.color + "15" }]}>
                <Ionicons name={f.icon} size={20} color={f.color} />
              </View>
              <Text style={styles.featureTitle}>{f.title}</Text>
              <Text style={styles.featureDesc}>{f.desc}</Text>
            </View>
          ))}
        </View>

        {/* CTA */}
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
              <Text style={styles.googleText}>Prijavi se preko Google-a</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Testimonial */}
        <View style={styles.testimonial}>
          <View style={styles.avatarRow}>
            <View style={[styles.avatarCircle, { backgroundColor: "#2563EB" }]}>
              <Text style={styles.avatarLetter}>M</Text>
            </View>
            <View style={[styles.avatarCircle, { backgroundColor: "#10B981", marginLeft: -8 }]}>
              <Text style={styles.avatarLetter}>I</Text>
            </View>
            <View style={[styles.avatarCircle, { backgroundColor: "#F59E0B", marginLeft: -8 }]}>
              <Text style={styles.avatarLetter}>A</Text>
            </View>
            <Text style={styles.testUsers}>  iznajmljivači diljem Hrvatske</Text>
          </View>
          <Text style={styles.testText}>
            &quot;Apartman sam napisala u 10 sekundi i rezervacije su porasle.&quot;
          </Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Ionicons key={i} name="star" size={12} color="#F59E0B" />
            ))}
            <Text style={styles.starText}>4.9 prosječna ocjena</Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>
          Prijavom prihvaćate uvjete korištenja i pravila privatnosti. 5 besplatnih generiranja, zatim Premium 4.99€ jednokratno.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC", overflow: "hidden" },
  orb: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    opacity: 0.35,
  },
  orbBlue: { backgroundColor: "#3B82F6", top: -80, left: -90 },
  orbPurple: { backgroundColor: "#A855F7", top: 180, right: -110 },
  scroll: { paddingHorizontal: 22 },
  hero: { alignItems: "center", marginBottom: 22 },
  logoBox: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    shadowColor: "#0F172A",
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  brand: { fontSize: 28, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  flagRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 6,
    marginBottom: 20,
    gap: 4,
  },
  flag: { fontSize: 13 },
  flagText: { fontSize: 11, color: "#0F172A", fontWeight: "700" },
  headline: {
    fontSize: 34,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
    lineHeight: 40,
    letterSpacing: -1,
  },
  headlineAccent: { color: "#2563EB" },
  tagline: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    marginTop: 12,
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  statsStrip: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginBottom: 18,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  statItem: { flex: 1, alignItems: "center" },
  statNum: { fontSize: 20, fontWeight: "800", color: "#2563EB" },
  statLabel: { fontSize: 11, color: "#64748B", marginTop: 2, fontWeight: "600" },
  statDivider: { width: 1, backgroundColor: "#E2E8F0", marginVertical: 6 },
  featuresGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 22 },
  featureCard: {
    flexBasis: "48%",
    flexGrow: 1,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 16,
    padding: 14,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  featureTitle: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  featureDesc: { fontSize: 11, color: "#64748B", marginTop: 2, lineHeight: 15 },
  googleBtn: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 18,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  googleText: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  testimonial: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 18,
    padding: 16,
    marginTop: 18,
  },
  avatarRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  avatarCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLetter: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  testUsers: { fontSize: 11, color: "#64748B", fontWeight: "600" },
  testText: { fontSize: 13, color: "#0F172A", fontStyle: "italic", lineHeight: 19 },
  starsRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 8 },
  starText: { fontSize: 11, color: "#64748B", fontWeight: "600", marginLeft: 6 },
  disclaimer: { fontSize: 10, color: "#94A3B8", textAlign: "center", marginTop: 16, lineHeight: 14 },
});
