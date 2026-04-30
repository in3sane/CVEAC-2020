import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { generateDescription, getIdentity } from "../src/api";

export default function Result() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    text: string;
    ad_type: string;
    style_sel: string;
    title: string;
    details: string;
  }>();

  const [text, setText] = useState<string>(String(params.text || ""));
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      Alert.alert("Greška", "Kopiranje nije uspjelo.");
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const id = await getIdentity();
      const res = await generateDescription({
        device_id: id,
        ad_type: String(params.ad_type || "Proizvod za prodaju"),
        style: String(params.style_sel || "Profesionalno"),
        title: String(params.title || ""),
        details: String(params.details || ""),
      });
      setText(res.text);
    } catch (e: any) {
      if (e?.status === 402) {
        Alert.alert("Limit dosegnut", "Iskoristili ste 5 besplatnih generiranja.", [
          { text: "U redu", onPress: () => router.replace("/") },
        ]);
      } else {
        Alert.alert("Greška", e?.message || "Greška pri ponovnom generiranju.");
      }
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.back()}
          testID="back-btn-header"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.h1}>Tvoj AI opis</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Hero card */}
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View style={styles.heroIcon}>
              <Ionicons name="sparkles" size={18} color="#60A5FA" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroSub}>AI generirano · GPT-4o</Text>
              <Text style={styles.heroTitle} numberOfLines={1}>
                {String(params.title || "Tvoj oglas")}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{String(params.ad_type)}</Text>
          </View>
          <View style={[styles.chip, styles.chipAlt]}>
            <Text style={[styles.chipText, styles.chipTextAlt]}>{String(params.style_sel)}</Text>
          </View>
        </View>

        <View style={styles.card} testID="result-text-card">
          <Text selectable style={styles.body}>
            {text}
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.primary} onPress={handleCopy} testID="copy-btn">
          <Ionicons
            name={copied ? "checkmark-circle" : "copy-outline"}
            size={20}
            color="#FFFFFF"
          />
          <Text style={styles.primaryText}>{copied ? "Kopirano!" : "Kopiraj tekst"}</Text>
        </TouchableOpacity>

        <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
          <TouchableOpacity
            style={[styles.secondary, { flex: 1 }]}
            onPress={handleRegenerate}
            disabled={regenerating}
            testID="regenerate-btn"
          >
            {regenerating ? (
              <ActivityIndicator color="#0F172A" />
            ) : (
              <>
                <Ionicons name="refresh" size={18} color="#0F172A" />
                <Text style={styles.secondaryText}>Generiraj novi</Text>
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.outline, { flex: 1 }]}
            onPress={() => router.replace("/")}
            testID="back-btn"
          >
            <Ionicons name="arrow-back" size={18} color="#2563EB" />
            <Text style={styles.outlineText}>Nazad</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 24 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  h1: { fontSize: 22, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCard: {
    backgroundColor: "#0F172A",
    borderRadius: 24,
    padding: 18,
    marginTop: 12,
    marginBottom: 12,
    overflow: "hidden",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  heroIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(59,130,246,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroSub: { color: "#94A3B8", fontSize: 12, fontWeight: "600" },
  heroTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  scroll: { paddingTop: 4, paddingBottom: 24 },
  metaRow: { flexDirection: "row", gap: 8, marginBottom: 12, flexWrap: "wrap" },
  chip: {
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipAlt: { backgroundColor: "#F1F5F9" },
  chipText: { fontSize: 12, color: "#2563EB", fontWeight: "700" },
  chipTextAlt: { color: "#0F172A" },
  card: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
  },
  body: { fontSize: 15, color: "#0F172A", lineHeight: 24 },
  footer: { paddingTop: 8, paddingBottom: 8 },
  primary: {
    backgroundColor: "#2563EB",
    paddingVertical: 16,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#2563EB",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondary: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 14,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryText: { color: "#0F172A", fontSize: 14, fontWeight: "700" },
  outline: {
    borderWidth: 1.5,
    borderColor: "#2563EB",
    paddingVertical: 14,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
  },
  outlineText: { color: "#2563EB", fontSize: 14, fontWeight: "700" },
});
