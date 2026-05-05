import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  fetchUsage,
  getIdentity,
  getStoredUser,
  logout,
  AuthUser,
  Usage,
} from "../src/api";

export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const u = await getStoredUser();
        setUser(u);
        const id = await getIdentity();
        const usg = await fetchUsage(id);
        setUsage(usg);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleLogout = async () => {
    const confirmed =
      Platform.OS === "web" && typeof window !== "undefined"
        ? window.confirm("Sigurno se želite odjaviti?")
        : await new Promise<boolean>((resolve) => {
            Alert.alert("Odjava", "Sigurno se želite odjaviti?", [
              { text: "Odustani", style: "cancel", onPress: () => resolve(false) },
              { text: "Odjavi se", style: "destructive", onPress: () => resolve(true) },
            ]);
          });
    if (!confirmed) return;
    await logout();
    router.replace("/login");
  };

  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.back()}
          testID="profile-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.h1}>Profil</Text>
        <View style={{ width: 44 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={styles.profileCard}>
            <View style={styles.avatarWrap}>
              {user?.picture ? (
                <Image source={{ uri: user.picture }} style={styles.avatar} testID="profile-avatar" />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
              )}
              {usage?.is_premium && (
                <View style={styles.premiumDot} testID="premium-dot">
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                </View>
              )}
            </View>

            <Text style={styles.name} testID="profile-name">
              {user?.name || "Korisnik"}
            </Text>
            <Text style={styles.email} testID="profile-email">
              {user?.email || "—"}
            </Text>

            {usage?.is_premium ? (
              <View style={styles.premiumBadge} testID="premium-badge">
                <Ionicons name="star" size={14} color="#FFFFFF" />
                <Text style={styles.premiumBadgeText}>Premium</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.upgradeBadge}
                onPress={() => router.replace("/")}
                testID="upgrade-badge"
              >
                <Ionicons name="lock-open" size={14} color="#2563EB" />
                <Text style={styles.upgradeBadgeText}>Otključaj Premium</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Stats */}
          <Text style={styles.sectionLabel}>Statistika</Text>
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue} testID="stat-count">
                {usage?.count ?? 0}
              </Text>
              <Text style={styles.statLabel}>Generirano</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue} testID="stat-remaining">
                {usage?.is_premium ? "∞" : Math.max(0, (usage?.free_limit || 5) - (usage?.count || 0))}
              </Text>
              <Text style={styles.statLabel}>Preostalo</Text>
            </View>
          </View>

          {/* Menu */}
          <Text style={styles.sectionLabel}>Postavke</Text>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => router.push("/history")}
            testID="menu-history"
          >
            <Ionicons name="time-outline" size={20} color="#0F172A" />
            <Text style={styles.menuText}>Povijest opisa</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => router.push("/settings")}
            testID="menu-settings"
          >
            <Ionicons name="settings-outline" size={20} color="#0F172A" />
            <Text style={styles.menuText}>Postavke</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuItem, styles.dangerItem]}
            onPress={handleLogout}
            testID="profile-logout-btn"
          >
            <Ionicons name="log-out-outline" size={20} color="#DC2626" />
            <Text style={[styles.menuText, { color: "#DC2626" }]}>Odjavi se</Text>
            <Ionicons name="chevron-forward" size={18} color="#FCA5A5" />
          </TouchableOpacity>

          <Text style={styles.footer}>OpisAI v1.0 • Hrvatska</Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 24 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  h1: { fontSize: 20, fontWeight: "700", color: "#0F172A" },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  profileCard: { alignItems: "center", paddingTop: 24, paddingBottom: 32 },
  avatarWrap: { position: "relative", marginBottom: 16 },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#EFF6FF" },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#2563EB" },
  avatarInitials: { color: "#FFFFFF", fontSize: 32, fontWeight: "800" },
  premiumDot: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  name: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  email: { fontSize: 14, color: "#64748B", marginTop: 4, marginBottom: 16 },
  premiumBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#10B981",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  premiumBadgeText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  upgradeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
    borderColor: "#2563EB",
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  upgradeBadgeText: { color: "#2563EB", fontWeight: "700", fontSize: 13 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 8,
    marginBottom: 12,
  },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
  },
  statValue: { fontSize: 28, fontWeight: "800", color: "#0F172A" },
  statLabel: { fontSize: 12, color: "#64748B", marginTop: 4, fontWeight: "600" },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 10,
  },
  menuText: { flex: 1, fontSize: 15, fontWeight: "600", color: "#0F172A" },
  dangerItem: { borderColor: "#FEE2E2", backgroundColor: "#FEF2F2" },
  footer: { textAlign: "center", color: "#94A3B8", fontSize: 11, marginTop: 24 },
});
