import React, { useState } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Platform,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { startStripeCheckout, startPaypalCheckout } from "./api";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

export default function PaywallModal({ visible, onClose }: Props) {
  const [loading, setLoading] = useState<"stripe" | "paypal" | null>(null);

  const originUrl = () => {
    if (Platform.OS === "web" && typeof window !== "undefined") return window.location.origin;
    return process.env.EXPO_PUBLIC_BACKEND_URL || "";
  };

  const goTo = (url: string) => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = url;
    } else {
      Alert.alert("Plaćanje", "Otvorite poveznicu u browseru za nastavak:\n" + url);
    }
  };

  const handleStripe = async () => {
    setLoading("stripe");
    try {
      const { url } = await startStripeCheckout(originUrl());
      goTo(url);
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "Stripe greška.");
      setLoading(null);
    }
  };

  const handlePaypal = async () => {
    setLoading("paypal");
    try {
      const { url } = await startPaypalCheckout(originUrl());
      goTo(url);
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "PayPal greška.");
      setLoading(null);
    }
  };

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="paywall-modal">
          <TouchableOpacity style={styles.close} onPress={onClose} testID="paywall-close-btn">
            <Ionicons name="close" size={24} color="#0F172A" />
          </TouchableOpacity>

          <ScrollView contentContainerStyle={{ paddingTop: 4 }} showsVerticalScrollIndicator={false}>
            <View style={styles.iconWrap}>
              <Ionicons name="lock-closed" size={36} color="#FFFFFF" />
            </View>

            <Text style={styles.title}>Otključaj neograničeno generiranje</Text>
            <Text style={styles.price}>2.99€</Text>
            <Text style={styles.subtitle}>Jednokratna kupnja, bez pretplate</Text>

            <View style={styles.features}>
              {[
                "Neograničeni opisi",
                "Svi stilovi pisanja",
                "Bez ograničenja i reklama",
                "Pohrana povijesti opisa",
              ].map((f) => (
                <View key={f} style={styles.featureRow}>
                  <Ionicons name="checkmark-circle" size={20} color="#10B981" />
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.cta, loading === "stripe" && { opacity: 0.7 }]}
              onPress={handleStripe}
              disabled={loading !== null}
              testID="pay-stripe-btn"
            >
              {loading === "stripe" ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="card" size={20} color="#FFFFFF" />
                  <Text style={styles.ctaText}>Plati karticom (Stripe)</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.paypalBtn, loading === "paypal" && { opacity: 0.7 }]}
              onPress={handlePaypal}
              disabled={loading !== null}
              testID="pay-paypal-btn"
            >
              {loading === "paypal" ? (
                <ActivityIndicator color="#003087" />
              ) : (
                <>
                  <Ionicons name="logo-paypal" size={20} color="#003087" />
                  <Text style={styles.paypalText}>Plati PayPal-om</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.disclaimer}>
              Sigurno plaćanje preko Stripe / PayPal. Bit ćete preusmjereni za dovršetak kupnje.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.55)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingTop: 28,
    paddingBottom: 36,
    maxHeight: "92%",
  },
  close: { position: "absolute", top: 16, right: 16, padding: 8, zIndex: 5 },
  iconWrap: {
    alignSelf: "center",
    width: 72,
    height: 72,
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
  title: { fontSize: 22, fontWeight: "700", color: "#0F172A", textAlign: "center", marginBottom: 8 },
  price: { fontSize: 42, fontWeight: "800", color: "#2563EB", textAlign: "center" },
  subtitle: { fontSize: 14, color: "#64748B", textAlign: "center", marginBottom: 20 },
  features: { gap: 12, marginBottom: 24 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  featureText: { fontSize: 15, color: "#0F172A", fontWeight: "500" },
  cta: {
    backgroundColor: "#2563EB",
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    shadowColor: "#2563EB",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  ctaText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  paypalBtn: {
    backgroundColor: "#FFC439",
    borderColor: "#003087",
    borderWidth: 1,
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  paypalText: { color: "#003087", fontSize: 16, fontWeight: "700" },
  disclaimer: { fontSize: 11, color: "#94A3B8", textAlign: "center", marginTop: 14 },
});
