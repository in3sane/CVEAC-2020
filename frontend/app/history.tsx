import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { fetchHistory, getDeviceId, HistoryItem } from "../src/api";

export default function History() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const id = await getDeviceId();
        const data = await fetchHistory(id);
        setItems(data);
      } catch (e: any) {
        Alert.alert("Greška", e?.message || "Greška pri dohvaćanju povijesti.");
        setItems([]);
      }
    })();
  }, []);

  const handleCopy = async (item: HistoryItem) => {
    await Clipboard.setStringAsync(item.text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom }]}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.back()}
          testID="history-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.h1}>Povijest</Text>
        <View style={{ width: 44 }} />
      </View>

      <Text style={styles.subtitle}>Zadnjih 5 generiranih opisa</Text>

      {items === null ? (
        <View style={styles.center} testID="history-loading">
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center} testID="history-empty">
          <Ionicons name="document-text-outline" size={48} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>Još nema opisa</Text>
          <Text style={styles.emptyText}>
            Generirajte svoj prvi AI opis pa će se pojaviti ovdje.
          </Text>
          <TouchableOpacity style={styles.primary} onPress={() => router.replace("/")}>
            <Text style={styles.primaryText}>Generiraj opis</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          {items.map((it) => (
            <View key={it.id} style={styles.card} testID={`history-card-${it.id}`}>
              <View style={styles.row}>
                <View style={styles.chip}>
                  <Text style={styles.chipText}>{it.ad_type}</Text>
                </View>
                <View style={[styles.chip, styles.chipAlt]}>
                  <Text style={[styles.chipText, styles.chipTextAlt]}>{it.style}</Text>
                </View>
              </View>
              {!!it.title && <Text style={styles.itemTitle}>{it.title}</Text>}
              <Text style={styles.itemBody} numberOfLines={4}>
                {it.text}
              </Text>
              <View style={styles.cardFooter}>
                <Text style={styles.date}>{new Date(it.created_at).toLocaleString("hr-HR")}</Text>
                <TouchableOpacity
                  style={styles.copyBtn}
                  onPress={() => handleCopy(it)}
                  testID={`history-copy-${it.id}`}
                >
                  <Ionicons
                    name={copiedId === it.id ? "checkmark-circle" : "copy-outline"}
                    size={16}
                    color="#2563EB"
                  />
                  <Text style={styles.copyText}>
                    {copiedId === it.id ? "Kopirano" : "Kopiraj"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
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
  subtitle: { fontSize: 14, color: "#64748B", marginTop: 8, marginBottom: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: "#0F172A", marginTop: 8 },
  emptyText: { fontSize: 14, color: "#64748B", textAlign: "center", paddingHorizontal: 24 },
  primary: {
    backgroundColor: "#2563EB",
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 18,
    marginTop: 8,
  },
  primaryText: { color: "#FFFFFF", fontWeight: "700" },
  card: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
  },
  row: { flexDirection: "row", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  chip: { backgroundColor: "#EFF6FF", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipAlt: { backgroundColor: "#E2E8F0" },
  chipText: { fontSize: 11, color: "#2563EB", fontWeight: "700" },
  chipTextAlt: { color: "#0F172A" },
  itemTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginBottom: 4 },
  itemBody: { fontSize: 13, color: "#334155", lineHeight: 20 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  date: { fontSize: 11, color: "#94A3B8" },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  copyText: { fontSize: 12, color: "#2563EB", fontWeight: "700" },
});
