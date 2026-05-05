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
  Image,
} from "react-native";import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Stepper, Chip } from "../src/StructuredInputs";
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
  "Apartman",
  "Kuća za odmor",
  "Booking.com opis",
  "Airbnb opis",
  "Nekretnina - stan",
  "Nekretnina - kuća",
  "Proizvod za prodaju",
  "Njuškalo oglas",
  "Facebook Marketplace",
  "eBay oglas",
  "Index oglasi",
  "Auto oglas",
  "Motocikl",
  "Kombi",
  "Usluga",
  "Posao / zapošljavanje",
  "Tečaj / edukacija",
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

const LANGUAGES: { k: string; flag: string }[] = [
  { k: "Hrvatski", flag: "🇭🇷" },
  { k: "Engleski", flag: "🇬🇧" },
  { k: "Njemački", flag: "🇩🇪" },
  { k: "Talijanski", flag: "🇮🇹" },
  { k: "Slovenski", flag: "🇸🇮" },
  { k: "Francuski", flag: "🇫🇷" },
  { k: "Španjolski", flag: "🇪🇸" },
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
  const [langOpen, setLangOpen] = useState(false);
  const [language, setLanguage] = useState<string>("Hrvatski");
  const [loading, setLoading] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);

  // Structured inputs — accommodation types
  const [rooms, setRooms] = useState(0);
  const [bathrooms, setBathrooms] = useState(0);
  const [guests, setGuests] = useState(0);
  const [amenities, setAmenities] = useState<string[]>([]);

  // Structured inputs — car
  const [carYear, setCarYear] = useState("");
  const [carKm, setCarKm] = useState("");
  const [carFuel, setCarFuel] = useState<string>("");
  const [price, setPrice] = useState("");

  const isAccommodation = [
    "Apartman",
    "Kuća za odmor",
    "Booking.com opis",
    "Airbnb opis",
    "Nekretnina - stan",
    "Nekretnina - kuća",
  ].includes(adType);
  const isCar = ["Auto oglas", "Motocikl", "Kombi"].includes(adType);
  const isProduct = [
    "Proizvod za prodaju",
    "Njuškalo oglas",
    "Facebook Marketplace",
    "eBay oglas",
    "Index oglasi",
  ].includes(adType);

  const toggleAmenity = (a: string) => {
    setAmenities((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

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
  void handleLogout; void user;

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
      const structured: Record<string, unknown> = {};
      if (isAccommodation) {
        if (rooms) structured.rooms = rooms;
        if (bathrooms) structured.bathrooms = bathrooms;
        if (guests) structured.guests = guests;
        if (amenities.length) structured.amenities = amenities;
      }
      if (isCar) {
        if (carYear) structured.year = carYear;
        if (carKm) structured.km = carKm;
        if (carFuel) structured.fuel = carFuel;
      }
      if (price) structured.price = price;

      const res = await generateDescription({
        device_id: deviceId,
        ad_type: adType,
        style: styleSel,
        title: title.trim(),
        details: details.trim(),
        language,
        structured: Object.keys(structured).length ? structured : undefined,
      } as any);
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

  const charCount = details.length;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h1} testID="home-title">
            StayBoost ✨
          </Text>
          <Text style={styles.subtitle}>
            {LANGUAGES.find((l) => l.k === language)?.flag}  AI copywriter za iznajmljivače
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.iconBtn, { marginLeft: 8 }]}
          onPress={() => router.push("/tools")}
          testID="tools-btn"
        >
          <Ionicons name="construct" size={22} color="#2563EB" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { marginLeft: 8 }]}
          onPress={() => router.push("/calendar")}
          testID="calendar-btn"
        >
          <Ionicons name="calendar" size={22} color="#10B981" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { marginLeft: 8 }]}
          onPress={() => router.push("/history")}
          testID="history-btn"
        >
          <Ionicons name="time-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { marginLeft: 8 }]}
          onPress={() => router.push("/profile")}
          testID="profile-btn"
        >
          {user?.picture ? (
            <Image source={{ uri: user.picture }} style={styles.avatarSmall} />
          ) : (
            <Ionicons name="person-circle-outline" size={26} color="#0F172A" />
          )}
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

        {/* Structured — Accommodation */}
        {isAccommodation && (
          <View style={styles.structBlock} testID="struct-accommodation">
            <Text style={styles.structTitle}>✨ Smart Templates — 1 klik</Text>
            <Text style={styles.templateHint}>Odaberi tip pa ti AI automatski popuni sadržaje</Text>
            <View style={styles.templateGrid}>
              {[
                { k: "Obiteljski odmor", e: "👨‍👩‍👧", s: "Obiteljski", am: ["WiFi", "Klima", "Parking", "Kuhinja", "Blizu plaže", "Pet-friendly"], g: 4, r: 2, b: 1 },
                { k: "Romantični bijeg", e: "💕", s: "Luksuzno", am: ["WiFi", "Klima", "Jacuzzi", "Pogled na more", "Terasa", "Kamin"], g: 2, r: 1, b: 1 },
                { k: "Luksuzni odmor", e: "✨", s: "Premium", am: ["WiFi", "Klima", "Bazen", "Jacuzzi", "Sauna", "Pogled na more", "Parking", "Kuhinja"], g: 6, r: 3, b: 2 },
                { k: "Poslovni put", e: "💼", s: "Profesionalno", am: ["WiFi", "Klima", "Radni kutak", "Centar grada", "Parking", "Aparat za kavu"], g: 2, r: 1, b: 1 },
                { k: "Eko & priroda", e: "🌿", s: "Turistički privlačno", am: ["WiFi", "Priroda", "Terasa", "Roštilj", "Kamin", "Bicikli", "Pet-friendly"], g: 4, r: 2, b: 1 },
                { k: "Grupni odmor", e: "🎉", s: "Prodajno", am: ["WiFi", "Klima", "Bazen", "Roštilj", "Terasa", "Parking", "Kuhinja"], g: 8, r: 4, b: 2 },
              ].map((t) => (
                <TouchableOpacity
                  key={t.k}
                  style={styles.templateCard}
                  onPress={() => {
                    setAmenities(t.am);
                    setGuests(t.g);
                    setRooms(t.r);
                    setBathrooms(t.b);
                    setStyleSel(t.s);
                  }}
                  testID={`template-${t.k}`}
                >
                  <Text style={styles.templateEmoji}>{t.e}</Text>
                  <Text style={styles.templateName}>{t.k}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.structTitle, { marginTop: 16 }]}>🏡 Brzi podaci o smještaju</Text>
            <Stepper label="Broj soba" icon="bed" value={rooms} onChange={setRooms} max={15} testID="rooms-stepper" />
            <Stepper label="Kupaonice" icon="water" value={bathrooms} onChange={setBathrooms} max={10} testID="baths-stepper" />
            <Stepper label="Kapacitet gostiju" icon="people" value={guests} onChange={setGuests} max={30} testID="guests-stepper" />
            <Text style={[styles.structSub, { marginTop: 8 }]}>Sadržaji ({amenities.length} odabrano)</Text>
            <View style={styles.chipWrap}>
              {[
                { k: "WiFi", i: "wifi" as const },
                { k: "Klima", i: "snow" as const },
                { k: "Grijanje", i: "thermometer" as const },
                { k: "Parking", i: "car" as const },
                { k: "Garaža", i: "car-sport" as const },
                { k: "Bazen", i: "water" as const },
                { k: "Jacuzzi", i: "water-outline" as const },
                { k: "Sauna", i: "flame" as const },
                { k: "Kamin", i: "bonfire" as const },
                { k: "Terasa", i: "sunny" as const },
                { k: "Balkon", i: "expand" as const },
                { k: "Vrt", i: "leaf" as const },
                { k: "Roštilj", i: "flame-outline" as const },
                { k: "Kuhinja", i: "restaurant" as const },
                { k: "Aparat za kavu", i: "cafe" as const },
                { k: "Perilica rublja", i: "shirt" as const },
                { k: "Perilica posuđa", i: "cube" as const },
                { k: "Mikrovalna", i: "flash" as const },
                { k: "TV / Netflix", i: "tv" as const },
                { k: "PlayStation", i: "game-controller" as const },
                { k: "Radni kutak", i: "laptop" as const },
                { k: "Blizu plaže", i: "umbrella" as const },
                { k: "Pogled na more", i: "eye" as const },
                { k: "Centar grada", i: "business" as const },
                { k: "Priroda", i: "trail-sign" as const },
                { k: "Bicikli", i: "bicycle" as const },
                { k: "Kajak", i: "boat" as const },
                { k: "Dizalo", i: "arrow-up-circle" as const },
                { k: "Dječji krevetić", i: "heart" as const },
                { k: "Pet-friendly", i: "paw" as const },
                { k: "Pušenje dozvoljeno", i: "cloud" as const },
                { k: "Bez stepenica", i: "accessibility" as const },
                { k: "Sigurni trezor", i: "lock-closed" as const },
                { k: "Ručnici uključeni", i: "checkmark-circle" as const },
              ].map((a) => (
                <Chip
                  key={a.k}
                  label={a.k}
                  icon={a.i}
                  selected={amenities.includes(a.k)}
                  onPress={() => toggleAmenity(a.k)}
                  testID={`amenity-${a.k}`}
                />
              ))}
            </View>
          </View>
        )}

        {/* Structured — Car */}
        {isCar && (
          <View style={styles.structBlock} testID="struct-car">
            <Text style={styles.structTitle}>🚗 Brzi podaci o autu</Text>
            <View style={styles.rowInputs}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={carYear}
                onChangeText={setCarYear}
                placeholder="Godina"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                maxLength={4}
                testID="car-year-input"
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={carKm}
                onChangeText={setCarKm}
                placeholder="Kilometri"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                testID="car-km-input"
              />
            </View>
            <Text style={[styles.structSub, { marginTop: 8 }]}>Gorivo</Text>
            <View style={styles.chipWrap}>
              {["Benzin", "Dizel", "Hibrid", "Električni", "Plin"].map((f) => (
                <Chip
                  key={f}
                  label={f}
                  icon="flash"
                  selected={carFuel === f}
                  onPress={() => setCarFuel(carFuel === f ? "" : f)}
                  testID={`fuel-${f}`}
                />
              ))}
            </View>
          </View>
        )}

        {/* Price (all types) */}
        {!isProduct || price ? null : null}
        <View style={[styles.rowInputs, { marginTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.labelInline}>💶 Cijena (opcionalno)</Text>
            <TextInput
              style={styles.input}
              value={price}
              onChangeText={setPrice}
              placeholder="npr. 250€, 15000€"
              placeholderTextColor="#94A3B8"
              testID="price-input"
            />
          </View>
        </View>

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

        {/* Language */}
        <Text style={styles.label}>🌍 Jezik opisa</Text>
        <TouchableOpacity
          style={styles.dropdown}
          onPress={() => setLangOpen(true)}
          testID="language-dropdown"
        >
          <Text style={styles.dropdownText}>
            {LANGUAGES.find((l) => l.k === language)?.flag}  {language}
          </Text>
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

      <PickerSheet
        title="Odaberi jezik opisa"
        options={LANGUAGES.map((l) => `${l.flag}  ${l.k}`)}
        visible={langOpen}
        selected={`${LANGUAGES.find((l) => l.k === language)?.flag}  ${language}`}
        onClose={() => setLangOpen(false)}
        onSelect={(v) => {
          const lang = LANGUAGES.find((l) => v.endsWith(l.k));
          if (lang) setLanguage(lang.k);
          setLangOpen(false);
        }}
        testIdPrefix="language-option"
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
  structBlock: {
    marginTop: 18,
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
  },
  structTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginBottom: 10 },
  structSub: { fontSize: 12, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.5 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  rowInputs: { flexDirection: "row", gap: 10 },
  labelInline: { fontSize: 13, fontWeight: "700", color: "#0F172A", marginBottom: 6 },
  templateHint: { fontSize: 12, color: "#64748B", marginTop: -4, marginBottom: 10 },
  templateGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  templateCard: {
    flexBasis: "31%",
    flexGrow: 1,
    backgroundColor: "#FFFFFF",
    borderColor: "#BFDBFE",
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  templateEmoji: { fontSize: 26, marginBottom: 4 },
  templateName: { fontSize: 11, color: "#0F172A", fontWeight: "700", textAlign: "center" },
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
