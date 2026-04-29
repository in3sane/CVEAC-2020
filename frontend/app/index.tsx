import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
  ActivityIndicator,
  Pressable,
} from "react-native";import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  fetchUsage,
  generateDescription,
  getIdentity,
  Usage,
  getStoredUser,
  logout,
  AuthUser,
  pollStripeStatus,
  capturePaypal,
} from "../src/api";
import PaywallModal from "../src/PaywallModal";

const AD_TYPES = [
  "Proizvod za prodaju",
  "Apartman",
  "Booking.com opis",
  "Airbnb opis",
  "Auto oglas",
];

const STYLES_LIST = [
  "Kratko i jasno",
  "Profesionalno",
  "Prodajno",
  "Luksuzno",
  "Turistički privlačno",
  "Obiteljski",
  "Premium",
];

const MAX_DETAILS = 800;

export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [deviceId, setDeviceId] = useState<string>("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);

  const [adType, setAdType] = useState<string>(AD_TYPES[0]);
  const [styleSel, setStyleSel] = useState<string>(STYLES_LIST[1]);
  const [title, setTitle] = useState<string>("");
  const [details, setDetails] = useState<string>("");

  const [adTypeOpen, setAdTypeOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  // Handle redirect back from Stripe / PayPal (web)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const stripeSession = params.get("stripe_session_id");
    const paypalToken = params.get("token"); // PayPal returns ?token=ORDER_ID&PayerID=...
    const paypalCancel = params.get("cancel") === "true";
    if (!stripeSession && !paypalToken) return;

    (async () => {
      try {
        if (stripeSession) {
          let attempts = 0;
          while (attempts < 6) {
            const st = await pollStripeStatus(stripeSession);
            if (st.payment_status === "paid") {
              Alert.alert("Plaćanje uspješno", "Premium je aktiviran. Hvala!");
              break;
            }
            if (st.status === "expired") {
              Alert.alert("Sesija isteka", "Pokušajte ponovno.");
              break;
            }
            await new Promise((r) => setTimeout(r, 2000));
            attempts++;
          }
        } else if (paypalToken && !paypalCancel) {
          const cap = await capturePaypal(paypalToken);
          if (cap.is_premium) Alert.alert("Plaćanje uspješno", "Premium je aktiviran. Hvala!");
        }
        // Refresh usage to reflect premium
        const id = await getIdentity();
        const u = await fetchUsage(id);
        setUsage(u);
      } catch (e: any) {
        Alert.alert("Greška", e?.message || "Greška pri provjeri plaćanja.");
      } finally {
        // Clean URL
        window.history.replaceState({}, "", window.location.pathname);
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      const u = await getStoredUser();
      setUser(u);
      const id = await getIdentity();
      setDeviceId(id);
      try {
        const usg = await fetchUsage(id);
        setUsage(usg);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const handleLogout = async () => {
    await logout();
    setUser(null);
    router.replace("/login");
  };

  const remainingLabel = useMemo(() => {
    if (!usage) return "—";
    if (usage.is_premium) return "Premium • neograničeno";
    return `${Math.max(0, usage.free_limit - usage.count)}/${usage.free_limit} besplatnih`;
  }, [usage]);

  const handleGenerate = async () => {
    if (!title.trim() && !details.trim()) {
      Alert.alert("Nedostaju podaci", "Unesite naziv ili detalje oglasa.");
      return;
    }
    if (usage && !usage.is_premium && usage.count >= usage.free_limit) {
      setPaywallOpen(true);
      return;
    }
    setLoading(true);
    try {
      const res = await generateDescription({
        device_id: deviceId,
        ad_type: adType,
        style: styleSel,
        title: title.trim(),
        details: details.trim(),
      });
      setUsage(res.usage);
      router.push({
        pathname: "/result",
        params: {
          text: res.text,
          ad_type: adType,
          style_sel: styleSel,
          title,
          details,
        },
      });
    } catch (e: any) {
      if (e?.status === 402) {
        setPaywallOpen(true);
      } else {
        Alert.alert("Greška", e?.message || "Greška pri generiranju opisa.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async () => {
    setUnlockLoading(true);
    try {
      const res = await unlockPremium(deviceId);
      if (res.is_premium) {
        const usg = await fetchUsage(deviceId);
        setUsage(usg);
        setPaywallOpen(false);
        Alert.alert("Premium aktiviran", "Sada imate neograničeno generiranje.");
      }
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "Kupnja nije uspjela.");
    } finally {
      setUnlockLoading(false);
    }
  };

  const charCount = details.length;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h1} testID="home-title">
            OpisAI
          </Text>
          <Text style={styles.subtitle}>AI generator oglasa</Text>
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.push("/history")}
          testID="history-btn"
        >
          <Ionicons name="time-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { marginLeft: 8 }]}
          onPress={handleLogout}
          testID="logout-btn"
        >
          <Ionicons name="log-out-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 140 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.tagline}>Napravi bolji oglas u nekoliko sekundi</Text>

        {/* Ad type */}
        <Text style={styles.label}>Odaberi vrstu oglasa</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => setAdTypeOpen(true)}
          testID="ad-type-dropdown"
        >
          <Text style={styles.dropdownText}>{adType}</Text>
          <Ionicons name="chevron-down" size={20} color="#64748B" />
        </TouchableOpacity>

        {/* Title */}
        <Text style={styles.label}>Naziv proizvoda, apartmana ili auta</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="npr. Apartman Marina, VW Golf 7, iPhone 13"
          placeholderTextColor="#94A3B8"
          testID="title-input"
        />

        {/* Details */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.label}>Unesi detalje</Text>
          <Text style={styles.counter}>
            {charCount}/{MAX_DETAILS}
          </Text>
        </View>
        <TextInput
          style={styles.textarea}
          value={details}
          onChangeText={(t) => setDetails(t.slice(0, MAX_DETAILS))}
          placeholder="Primjer: stanje, lokacija, cijena, oprema, prednosti, godina, kilometri, broj soba..."
          placeholderTextColor="#94A3B8"
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          testID="details-input"
        />

        {/* Style */}
        <Text style={styles.label}>Odaberi stil</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => setStyleOpen(true)}
          testID="style-dropdown"
        >
          <Text style={styles.dropdownText}>{styleSel}</Text>
          <Ionicons name="chevron-down" size={20} color="#64748B" />
        </TouchableOpacity>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.cta, loading && { opacity: 0.7 }]}
          onPress={handleGenerate}
          disabled={loading}
          testID="generate-btn"
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="sparkles" size={20} color="#FFFFFF" />
              <Text style={styles.ctaText}>Generiraj opis</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.usage} testID="usage-label">
          {remainingLabel}
        </Text>
      </View>

      {/* Ad type picker */}
      <PickerSheet
        title="Odaberi vrstu oglasa"
        options={AD_TYPES}
        visible={adTypeOpen}
        selected={adType}
        onClose={() => setAdTypeOpen(false)}
        onSelect={(v) => {
          setAdType(v);
          setAdTypeOpen(false);
        }}
        testIdPrefix="ad-type-option"
      />
      <PickerSheet
        title="Odaberi stil"
        options={STYLES_LIST}
        visible={styleOpen}
        selected={styleSel}
        onClose={() => setStyleOpen(false)}
        onSelect={(v) => {
          setStyleSel(v);
          setStyleOpen(false);
        }}
        testIdPrefix="style-option"
      />

      <PaywallModal
        visible={paywallOpen}
        onClose={() => setPaywallOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

function PickerSheet({
  title,
  options,
  visible,
  selected,
  onClose,
  onSelect,
  testIdPrefix,
}: {
  title: string;
  options: string[];
  visible: boolean;
  selected: string;
  onClose: () => void;
  onSelect: (v: string) => void;
  testIdPrefix: string;
}) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <Pressable style={pickerStyles.backdrop} onPress={onClose}>
        <Pressable style={pickerStyles.sheet} onPress={() => {}}>
          <Text style={pickerStyles.title}>{title}</Text>
          {options.map((opt, i) => {
            const isSel = opt === selected;
            return (
              <TouchableOpacity
                key={opt}
                style={[pickerStyles.option, isSel && pickerStyles.optionSel]}
                onPress={() => onSelect(opt)}
                testID={`${testIdPrefix}-${i}`}
              >
                <Text style={[pickerStyles.optionText, isSel && pickerStyles.optionTextSel]}>
                  {opt}
                </Text>
                {isSel && <Ionicons name="checkmark" size={20} color="#2563EB" />}
              </TouchableOpacity>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 8,
    backgroundColor: "#FFFFFF",
  },
  h1: { fontSize: 28, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: "#2563EB", fontWeight: "600", marginTop: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { paddingHorizontal: 24, paddingTop: 8 },
  tagline: { fontSize: 15, color: "#64748B", marginBottom: 24, lineHeight: 22 },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 18,
    marginBottom: 8,
  },
  dropdown: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropdownText: { fontSize: 15, color: "#0F172A", fontWeight: "600" },
  input: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 54,
    fontSize: 15,
    color: "#0F172A",
  },
  textarea: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 140,
    fontSize: 15,
    color: "#0F172A",
  },
  counter: { fontSize: 12, color: "#94A3B8", fontWeight: "600" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopColor: "#F1F5F9",
    borderTopWidth: 1,
    alignItems: "center",
  },
  cta: {
    width: "100%",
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
  usage: { fontSize: 12, color: "#64748B", marginTop: 8, fontWeight: "600" },
});

const pickerStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 12,
    textAlign: "center",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  optionSel: { backgroundColor: "#EFF6FF" },
  optionText: { fontSize: 15, color: "#0F172A", fontWeight: "500" },
  optionTextSel: { color: "#2563EB", fontWeight: "700" },
});
