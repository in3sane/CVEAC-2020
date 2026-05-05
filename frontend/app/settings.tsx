import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchUsage, getIdentity, Usage, getStoredUser } from "../src/api";

const APP_VERSION = "1.0.0";

const LANGUAGES = [
  { k: "Hrvatski", flag: "🇭🇷" },
  { k: "Engleski", flag: "🇬🇧" },
  { k: "Njemački", flag: "🇩🇪" },
  { k: "Talijanski", flag: "🇮🇹" },
];

export default function Settings() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [defaultLang, setDefaultLang] = useState("Hrvatski");
  const [emojiBoost, setEmojiBoost] = useState(true);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    (async () => {
      const lang = (await AsyncStorage.getItem("opisai_default_lang")) || "Hrvatski";
      setDefaultLang(lang);
      const eb = await AsyncStorage.getItem("opisai_emoji_boost");
      setEmojiBoost(eb !== "0");
      const u = await getStoredUser();
      setUser(u);
      try {
        const id = await getIdentity();
        const usg = await fetchUsage(id);
        setUsage(usg);
      } catch { /* ignore */ }
    })();
  }, []);

  const setLang = async (k: string) => {
    setDefaultLang(k);
    await AsyncStorage.setItem("opisai_default_lang", k);
  };
  const toggleEmoji = async (v: boolean) => {
    setEmojiBoost(v);
    await AsyncStorage.setItem("opisai_emoji_boost", v ? "1" : "0");
  };

  const handleReset = () => {
    const doReset = async () => {
      const keep = ["opisai_session_token", "opisai_user", "opisai_device_id"];
      const keys = await AsyncStorage.getAllKeys();
      const toRemove = keys.filter((k) => !keep.includes(k));
      await AsyncStorage.multiRemove(toRemove);
      Alert.alert("✅ Resetirano", "Postavke su vraćene na zadane vrijednosti.");
      setDefaultLang("Hrvatski");
      setEmojiBoost(true);
    };
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm("Resetirati lokalne postavke?")) doReset();
    } else {
      Alert.alert("Reset postavki", "Resetirati lokalne postavke?", [
        { text: "Odustani", style: "cancel" },
        { text: "Resetiraj", style: "destructive", onPress: doReset },
      ]);
    }
  };

  return (
    <View style={[s.c, { paddingTop: insets.top + 12, paddingBottom: insets.bottom }]}>
      <View style={s.header}>
        <TouchableOpacity style={s.iconBtn} onPress={() => router.back()} testID="settings-back">
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={s.h1}>⚙️ Postavke</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {/* PRO badge */}
        {usage?.is_premium ? (
          <View style={[s.proCard, { backgroundColor: "#10B981" }]} testID="pro-badge">
            <Ionicons name="checkmark-circle" size={28} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={s.proTitle}>Premium unlocked</Text>
              <Text style={s.proSub}>Hvala što podržavate StayBoost AI ✨</Text>
            </View>
            <Text style={s.proInf}>∞</Text>
          </View>
        ) : (
          <TouchableOpacity style={[s.proCard, { backgroundColor: "#0F172A" }]} onPress={() => router.replace("/")}>
            <Ionicons name="lock-closed" size={26} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={s.proTitle}>Otključaj Premium</Text>
              <Text style={s.proSub}>4.99€ jednokratno · neograničeno generiranje</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        )}

        <Text style={s.section}>Generiranje</Text>
        <Text style={s.label}>Zadani jezik opisa</Text>
        <View style={s.langRow}>
          {LANGUAGES.map((l) => (
            <TouchableOpacity
              key={l.k}
              style={[s.langPill, defaultLang === l.k && s.langPillSel]}
              onPress={() => setLang(l.k)}
              testID={`lang-${l.k}`}
            >
              <Text style={[s.langText, defaultLang === l.k && s.langTextSel]}>{l.flag} {l.k}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowTitle}>✨ Emoji Smart Boost</Text>
            <Text style={s.rowSub}>Automatski dodaje smislene emojije u opise (max 5-8)</Text>
          </View>
          <Switch value={emojiBoost} onValueChange={toggleEmoji} testID="emoji-switch" />
        </View>

        <Text style={s.section}>Račun</Text>
        {user && (
          <View style={s.row}>
            <Ionicons name="person-circle" size={20} color="#0F172A" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.rowTitle}>{user.name}</Text>
              <Text style={s.rowSub}>{user.email}</Text>
            </View>
          </View>
        )}
        <TouchableOpacity style={s.row} onPress={() => router.push("/profile")}>
          <Ionicons name="key" size={20} color="#0F172A" />
          <Text style={[s.rowTitle, { marginLeft: 10, flex: 1 }]}>Upravljanje računom</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <Text style={s.section}>Aplikacija</Text>
        <TouchableOpacity style={s.row} onPress={handleReset} testID="reset-btn">
          <Ionicons name="refresh" size={20} color="#DC2626" />
          <Text style={[s.rowTitle, { marginLeft: 10, flex: 1, color: "#DC2626" }]}>Resetiraj postavke</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.row} onPress={() => Linking.openURL("https://stayboost.ai/privacy")}>
          <Ionicons name="shield-checkmark" size={20} color="#0F172A" />
          <Text style={[s.rowTitle, { marginLeft: 10, flex: 1 }]}>Privatnost</Text>
          <Ionicons name="open-outline" size={16} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={s.row} onPress={() => Linking.openURL("https://stayboost.ai/terms")}>
          <Ionicons name="document-text" size={20} color="#0F172A" />
          <Text style={[s.rowTitle, { marginLeft: 10, flex: 1 }]}>Uvjeti korištenja</Text>
          <Ionicons name="open-outline" size={16} color="#94A3B8" />
        </TouchableOpacity>

        <View style={[s.row, { justifyContent: "center", marginTop: 16, opacity: 0.6 }]}>
          <Text style={{ fontSize: 11, color: "#64748B" }}>StayBoost AI · v{APP_VERSION}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: "#F7F8FA", paddingHorizontal: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  iconBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  proCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 18, borderRadius: 22, marginTop: 8, marginBottom: 8 },
  proTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  proSub: { color: "rgba(255,255,255,0.8)", fontSize: 12, marginTop: 2 },
  proInf: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  section: { fontSize: 12, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.5, marginTop: 22, marginBottom: 8, paddingLeft: 4 },
  label: { fontSize: 12, color: "#64748B", fontWeight: "600", marginBottom: 6, paddingLeft: 4 },
  langRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  langPill: { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  langPillSel: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  langText: { fontSize: 13, color: "#0F172A", fontWeight: "600" },
  langTextSel: { color: "#FFFFFF" },
  row: { flexDirection: "row", alignItems: "center", gap: 0, backgroundColor: "#FFFFFF", padding: 14, borderRadius: 16, marginBottom: 8 },
  rowTitle: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  rowSub: { fontSize: 12, color: "#64748B", marginTop: 2 },
});
