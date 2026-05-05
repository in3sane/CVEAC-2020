import React, { useEffect, useMemo, useState, useCallback } from "react";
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
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Calendar, LocaleConfig, DateData } from "react-native-calendars";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  scheduleReminder,
  cancelReminders,
  sendTestNotification,
  ensureNotificationsPermission,
  notificationsSupported,
  isRunningInExpoGo,
  NOT_SUPPORTED_MESSAGE,
} from "../src/notifications";

// ----------------- Croatian locale -----------------
LocaleConfig.locales["hr"] = {
  monthNames: [
    "Siječanj",
    "Veljača",
    "Ožujak",
    "Travanj",
    "Svibanj",
    "Lipanj",
    "Srpanj",
    "Kolovoz",
    "Rujan",
    "Listopad",
    "Studeni",
    "Prosinac",
  ],
  monthNamesShort: [
    "Sij",
    "Velj",
    "Ožu",
    "Tra",
    "Svi",
    "Lip",
    "Srp",
    "Kol",
    "Ruj",
    "Lis",
    "Stu",
    "Pro",
  ],
  dayNames: [
    "Nedjelja",
    "Ponedjeljak",
    "Utorak",
    "Srijeda",
    "Četvrtak",
    "Petak",
    "Subota",
  ],
  dayNamesShort: ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"],
  today: "Danas",
};
LocaleConfig.defaultLocale = "hr";

// ----------------- Types -----------------
type Reservation = {
  id: string;
  guestName: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD (exclusive — checkout day is the day guest leaves)
  price: number;
  notes: string;
  createdAt: number;
  /** scheduled local notification ids */
  notificationIds?: string[];
};

const STORAGE_KEY = "stayboost.reservations.v1";

// ----------------- Reminder helpers -----------------
async function scheduleReservationReminders(
  guestName: string,
  checkIn: string,
  checkOut: string
): Promise<string[]> {
  const ids: string[] = [];
  const dayBefore = addDays(checkIn, -1);
  const checkoutDayBefore = addDays(checkOut, -1);

  const r1 = await scheduleReminder({
    title: "🛎️ Sutra dolazi gost",
    body: `${guestName} dolazi sutra (${formatNice(checkIn)}). Pripremi smještaj!`,
    dateStr: dayBefore,
    hour: 18,
  });
  if (r1) ids.push(r1);

  const r2 = await scheduleReminder({
    title: "🏠 Danas dolazi gost",
    body: `${guestName} dolazi danas (${formatNice(checkIn)}). Provjeri ključeve!`,
    dateStr: checkIn,
    hour: 9,
  });
  if (r2) ids.push(r2);

  if (compareDate(checkoutDayBefore, checkIn) >= 0) {
    const r3 = await scheduleReminder({
      title: "👋 Sutra check-out",
      body: `${guestName} odlazi sutra (${formatNice(checkOut)}). Pripremi čišćenje!`,
      dateStr: checkoutDayBefore,
      hour: 18,
    });
    if (r3) ids.push(r3);
  }

  return ids;
}

// ----------------- Helpers -----------------
const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const addDays = (yyyyMmDd: string, days: number) => {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
};
const compareDate = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const formatNice = (yyyyMmDd: string) => {
  if (!yyyyMmDd) return "—";
  const [y, m, d] = yyyyMmDd.split("-");
  return `${d}.${m}.${y}.`;
};
const daysBetween = (a: string, b: string) => {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  const dt1 = new Date(y1, m1 - 1, d1).getTime();
  const dt2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((dt2 - dt1) / 86400000);
};
const monthKey = (yyyyMmDd: string) => yyyyMmDd.slice(0, 7);
const daysInMonth = (year: number, month0: number) =>
  new Date(year, month0 + 1, 0).getDate();

// ----------------- Screen -----------------
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [currentMonth, setCurrentMonth] = useState<string>(monthKey(todayStr()));
  const [selectedDay, setSelectedDay] = useState<string>(todayStr());

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [datePickerFor, setDatePickerFor] = useState<null | "in" | "out">(null);

  // Form state
  const [guestName, setGuestName] = useState("");
  const [checkIn, setCheckIn] = useState<string>(todayStr());
  const [checkOut, setCheckOut] = useState<string>(addDays(todayStr(), 1));
  const [price, setPrice] = useState<string>("");
  const [notes, setNotes] = useState("");

  // ---- Load on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setReservations(JSON.parse(raw));
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const persist = useCallback(async (list: Reservation[]) => {
    setReservations(list);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      /* ignore */
    }
  }, []);

  // ---- Build markedDates with priceDots
  const { markedDates, busyDateSet, priceMap } = useMemo(() => {
    const marked: Record<string, any> = {};
    const busySet = new Set<string>();
    const prices: Record<string, number> = {};

    for (const r of reservations) {
      // Reserve all nights between checkIn (inclusive) and checkOut (exclusive)
      // r.price is stored as price per night
      let d = r.checkIn;
      while (compareDate(d, r.checkOut) < 0) {
        busySet.add(d);
        prices[d] = (prices[d] || 0) + r.price;
        d = addDays(d, 1);
      }
    }

    busySet.forEach((day) => {
      marked[day] = {
        customStyles: {
          container: {
            backgroundColor: "#FEE2E2",
            borderRadius: 10,
          },
          text: {
            color: "#B91C1C",
            fontWeight: "700",
          },
        },
      };
    });

    // Selected day overlay
    if (selectedDay) {
      const existing = marked[selectedDay] || {};
      marked[selectedDay] = {
        ...existing,
        selected: true,
        customStyles: {
          container: {
            backgroundColor: busySet.has(selectedDay) ? "#DC2626" : "#2563EB",
            borderRadius: 10,
          },
          text: { color: "#FFFFFF", fontWeight: "800" },
        },
      };
    }

    return { markedDates: marked, busyDateSet: busySet, priceMap: prices };
  }, [reservations, selectedDay]);

  // ---- Stats for current month
  const stats = useMemo(() => {
    const [y, mStr] = currentMonth.split("-");
    const year = Number(y);
    const month0 = Number(mStr) - 1;
    const total = daysInMonth(year, month0);
    let busy = 0;
    let revenue = 0;
    const monthReservations: Reservation[] = [];
    const seenIds = new Set<string>();

    for (let day = 1; day <= total; day++) {
      const key = `${year}-${pad(month0 + 1)}-${pad(day)}`;
      if (busyDateSet.has(key)) busy++;
    }

    for (const r of reservations) {
      // Count reservation revenue if any night in this month
      let d = r.checkIn;
      let touchesMonth = false;
      while (compareDate(d, r.checkOut) < 0) {
        if (d.startsWith(currentMonth)) {
          touchesMonth = true;
          break;
        }
        d = addDays(d, 1);
      }
      if (touchesMonth) {
        if (!seenIds.has(r.id)) {
          monthReservations.push(r);
          seenIds.add(r.id);
        }
        // r.price is stored as price-per-night, so revenue = price × nights-in-this-month
        let cd = r.checkIn;
        while (compareDate(cd, r.checkOut) < 0) {
          if (cd.startsWith(currentMonth)) revenue += r.price;
          cd = addDays(cd, 1);
        }
      }
    }

    const occupancy = total > 0 ? Math.round((busy / total) * 100) : 0;
    monthReservations.sort((a, b) => compareDate(a.checkIn, b.checkIn));
    return { total, busy, free: total - busy, occupancy, revenue, list: monthReservations };
  }, [currentMonth, busyDateSet, reservations]);

  // ---- Reservations for selected day
  const dayReservations = useMemo(() => {
    return reservations.filter(
      (r) => compareDate(r.checkIn, selectedDay) <= 0 && compareDate(selectedDay, r.checkOut) < 0
    );
  }, [selectedDay, reservations]);

  // ---- Open modal
  const openAdd = (forDay?: string) => {
    setEditingId(null);
    setGuestName("");
    setCheckIn(forDay || selectedDay || todayStr());
    setCheckOut(addDays(forDay || selectedDay || todayStr(), 1));
    setPrice("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (r: Reservation) => {
    setEditingId(r.id);
    setGuestName(r.guestName);
    setCheckIn(r.checkIn);
    setCheckOut(r.checkOut);
    setPrice(String(r.price || ""));
    setNotes(r.notes || "");
    setModalOpen(true);
  };

  // ---- Validation + save
  const handleSave = async () => {
    if (!guestName.trim()) {
      Alert.alert("Nedostaje podatak", "Unesite ime gosta.");
      return;
    }
    if (compareDate(checkOut, checkIn) <= 0) {
      Alert.alert("Neispravan datum", "Odjava mora biti nakon prijave.");
      return;
    }

    // Conflict check (skip if editing same id)
    let probe = checkIn;
    while (compareDate(probe, checkOut) < 0) {
      const conflicting = reservations.find(
        (r) =>
          r.id !== editingId &&
          compareDate(r.checkIn, probe) <= 0 &&
          compareDate(probe, r.checkOut) < 0
      );
      if (conflicting) {
        Alert.alert(
          "Termin zauzet",
          `Datum ${formatNice(probe)} je već zauzet (${conflicting.guestName}).`
        );
        return;
      }
      probe = addDays(probe, 1);
    }

    const num = parseFloat(price.replace(",", ".")) || 0;

    // Cancel old reminders if editing
    if (editingId) {
      const old = reservations.find((r) => r.id === editingId);
      if (old?.notificationIds?.length) {
        await cancelReminders(old.notificationIds);
      }
    }

    // Schedule new reminders
    const notificationIds = await scheduleReservationReminders(
      guestName.trim(),
      checkIn,
      checkOut
    );

    let next: Reservation[];
    if (editingId) {
      next = reservations.map((r) =>
        r.id === editingId
          ? {
              ...r,
              guestName: guestName.trim(),
              checkIn,
              checkOut,
              price: num,
              notes: notes.trim(),
              notificationIds,
            }
          : r
      );
    } else {
      next = [
        ...reservations,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          guestName: guestName.trim(),
          checkIn,
          checkOut,
          price: num,
          notes: notes.trim(),
          createdAt: Date.now(),
          notificationIds,
        },
      ];
    }

    await persist(next);
    setModalOpen(false);

    if (notificationIds.length > 0) {
      Alert.alert(
        "✅ Spremljeno",
        `Postavljeno ${notificationIds.length} ${
          notificationIds.length === 1 ? "podsjetnik" : "podsjetnika"
        } 🔔\n\n• Dan prije dolaska (18:00)\n• Na dan dolaska (09:00)\n• Dan prije odlaska (18:00)`
      );
    }
  };

  const handleDelete = (r: Reservation) => {
    Alert.alert(
      "Brisanje rezervacije",
      `Obrisati rezervaciju "${r.guestName}"?`,
      [
        { text: "Odustani", style: "cancel" },
        {
          text: "Obriši",
          style: "destructive",
          onPress: async () => {
            if (r.notificationIds?.length) {
              await cancelReminders(r.notificationIds);
            }
            await persist(reservations.filter((x) => x.id !== r.id));
            setModalOpen(false);
          },
        },
      ]
    );
  };

  const handleTestNotification = async () => {
    if (!notificationsSupported()) {
      Alert.alert("Podsjetnici nedostupni", NOT_SUPPORTED_MESSAGE);
      return;
    }
    const ok = await ensureNotificationsPermission();
    if (!ok) {
      Alert.alert(
        "Dozvole potrebne",
        "Aplikacija nema dozvolu za slanje obavijesti. Otvori postavke uređaja → Obavijesti → StayBoost AI → uključi obavijesti."
      );
      return;
    }
    const sent = await sendTestNotification();
    if (sent) {
      Alert.alert(
        "🔔 Test podsjetnik poslan",
        "Stići će za 5 sekundi. Ako želiš zatvori aplikaciju da vidiš kako izgleda obavijest."
      );
    } else {
      Alert.alert("Greška", "Nije moguće poslati test obavijest na ovom uređaju.");
    }
  };

  // ----------------- Render -----------------
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.back()}
          testID="cal-back"
        >
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.h1}>Rezervacije 📅</Text>
          <Text style={styles.subtitle}>Slobodni / zauzeti datumi  •  🔔 podsjetnici</Text>
        </View>
        <TouchableOpacity
          style={[styles.iconBtn, { marginRight: 8 }]}
          onPress={handleTestNotification}
          testID="cal-test-notif"
        >
          <Ionicons
            name={notificationsSupported() ? "notifications" : "notifications-off"}
            size={20}
            color={notificationsSupported() ? "#F59E0B" : "#94A3B8"}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: "#2563EB" }]}
          onPress={() => openAdd()}
          testID="cal-add-top"
        >
          <Ionicons name="add" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Calendar */}
        <View style={styles.calWrap}>
          <Calendar
            firstDay={1}
            markingType="custom"
            markedDates={markedDates}
            onDayPress={(d: DateData) => setSelectedDay(d.dateString)}
            onMonthChange={(m: DateData) => setCurrentMonth(m.dateString.slice(0, 7))}
            enableSwipeMonths
            theme={{
              backgroundColor: "#FFFFFF",
              calendarBackground: "#FFFFFF",
              textSectionTitleColor: "#64748B",
              monthTextColor: "#0F172A",
              textMonthFontWeight: "800",
              textMonthFontSize: 18,
              dayTextColor: "#0F172A",
              todayTextColor: "#2563EB",
              arrowColor: "#2563EB",
              textDayFontWeight: "600",
              textDayHeaderFontWeight: "700",
            }}
            dayComponent={({ date, state, marking }: any) => {
              const ds = date?.dateString as string;
              const busy = busyDateSet.has(ds);
              const selected = ds === selectedDay;
              const dayPrice = priceMap[ds];

              const bg = selected
                ? busy
                  ? "#DC2626"
                  : "#2563EB"
                : busy
                ? "#FEE2E2"
                : "transparent";
              const color = selected
                ? "#FFFFFF"
                : busy
                ? "#B91C1C"
                : state === "disabled"
                ? "#CBD5E1"
                : "#0F172A";
              return (
                <TouchableOpacity
                  onPress={() => setSelectedDay(ds)}
                  style={{
                    width: 38,
                    height: 44,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: bg,
                  }}
                  testID={`cal-day-${ds}`}
                >
                  <Text style={{ color, fontWeight: "700", fontSize: 14 }}>{date.day}</Text>
                  {dayPrice ? (
                    <Text
                      style={{
                        fontSize: 9,
                        fontWeight: "700",
                        color: selected ? "#FFFFFF" : "#B91C1C",
                        marginTop: 1,
                      }}
                      numberOfLines={1}
                    >
                      {Math.round(dayPrice)}€
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            }}
          />

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: "#FEE2E2", borderColor: "#FCA5A5" }]} />
              <Text style={styles.legendText}>Zauzeto</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: "#FFFFFF", borderColor: "#CBD5E1" }]} />
              <Text style={styles.legendText}>Slobodno</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: "#2563EB", borderColor: "#2563EB" }]} />
              <Text style={styles.legendText}>Odabrano</Text>
            </View>
          </View>
        </View>

        {/* Expo Go warning */}
        {isRunningInExpoGo() ? (
          <View style={styles.expoGoBanner}>
            <Ionicons name="information-circle" size={18} color="#92400E" />
            <Text style={styles.expoGoText}>
              {NOT_SUPPORTED_MESSAGE}
            </Text>
          </View>
        ) : null}

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: "#EFF6FF" }]}>
            <Text style={[styles.statValue, { color: "#1D4ED8" }]}>{stats.occupancy}%</Text>
            <Text style={styles.statLabel}>Popunjenost</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: "#ECFDF5" }]}>
            <Text style={[styles.statValue, { color: "#047857" }]}>
              {stats.revenue.toFixed(0)}€
            </Text>
            <Text style={styles.statLabel}>Prihod (mj.)</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: "#FEF2F2" }]}>
            <Text style={[styles.statValue, { color: "#B91C1C" }]}>
              {stats.busy}/{stats.total}
            </Text>
            <Text style={styles.statLabel}>Zauzetih dana</Text>
          </View>
        </View>

        {/* Selected day */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>📍 {formatNice(selectedDay)}</Text>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => openAdd(selectedDay)}
              testID="cal-add-day"
            >
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.smallBtnText}>Dodaj</Text>
            </TouchableOpacity>
          </View>
          {dayReservations.length === 0 ? (
            <View style={styles.emptyDay}>
              <Ionicons name="checkmark-circle" size={22} color="#10B981" />
              <Text style={styles.emptyDayText}>Slobodno — nema rezervacija ovaj dan.</Text>
            </View>
          ) : (
            dayReservations.map((r) => (
              <ReservationItem key={r.id} r={r} onPress={() => openEdit(r)} />
            ))
          )}
        </View>

        {/* All month reservations */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📋 Sve rezervacije ovog mjeseca</Text>
          {stats.list.length === 0 ? (
            <View style={styles.emptyDay}>
              <Ionicons name="calendar-outline" size={22} color="#64748B" />
              <Text style={styles.emptyDayText}>Još nema rezervacija u ovom mjesecu.</Text>
            </View>
          ) : (
            stats.list.map((r) => (
              <ReservationItem key={r.id} r={r} onPress={() => openEdit(r)} showRange />
            ))
          )}
        </View>
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
        onPress={() => openAdd()}
        testID="cal-fab"
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Add/Edit modal */}
      <Modal transparent animationType="slide" visible={modalOpen} onRequestClose={() => setModalOpen(false)}>
        <Pressable style={modalStyles.backdrop} onPress={() => setModalOpen(false)}>
          <Pressable style={modalStyles.sheet} onPress={() => {}}>
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={modalStyles.handle} />
              <Text style={modalStyles.title}>
                {editingId ? "Uredi rezervaciju" : "Nova rezervacija"}
              </Text>

              <ScrollView style={{ maxHeight: 540 }} keyboardShouldPersistTaps="handled">
                <Text style={modalStyles.label}>👤 Ime gosta</Text>
                <TextInput
                  style={modalStyles.input}
                  value={guestName}
                  onChangeText={setGuestName}
                  placeholder="npr. Marko Marković"
                  placeholderTextColor="#94A3B8"
                  testID="res-guest"
                />

                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={modalStyles.label}>📅 Prijava</Text>
                    <TouchableOpacity
                      style={modalStyles.dateBtn}
                      onPress={() => setDatePickerFor("in")}
                      testID="res-checkin-btn"
                    >
                      <Ionicons name="calendar-outline" size={16} color="#2563EB" />
                      <Text style={modalStyles.dateBtnText}>{formatNice(checkIn)}</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={modalStyles.label}>📅 Odjava</Text>
                    <TouchableOpacity
                      style={modalStyles.dateBtn}
                      onPress={() => setDatePickerFor("out")}
                      testID="res-checkout-btn"
                    >
                      <Ionicons name="calendar-outline" size={16} color="#2563EB" />
                      <Text style={modalStyles.dateBtnText}>{formatNice(checkOut)}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {checkIn && checkOut && compareDate(checkOut, checkIn) > 0 ? (
                  <Text style={modalStyles.nightsHint}>
                    🌙 {daysBetween(checkIn, checkOut)}{" "}
                    {daysBetween(checkIn, checkOut) === 1 ? "noć" : "noći"}
                  </Text>
                ) : null}

                <Text style={modalStyles.label}>💶 Cijena po noći (€)</Text>
                <TextInput
                  style={modalStyles.input}
                  value={price}
                  onChangeText={setPrice}
                  placeholder="npr. 80 (€ po noći)"
                  keyboardType="decimal-pad"
                  placeholderTextColor="#94A3B8"
                  testID="res-price"
                />
                {price && !isNaN(parseFloat(price.replace(",", "."))) && checkIn && checkOut && compareDate(checkOut, checkIn) > 0 ? (
                  <Text style={modalStyles.totalHint}>
                    💰 Ukupno: {daysBetween(checkIn, checkOut)} × {parseFloat(price.replace(",", "."))}€ ={" "}
                    <Text style={{ fontWeight: "800", color: "#047857" }}>
                      {(parseFloat(price.replace(",", ".")) * daysBetween(checkIn, checkOut)).toFixed(0)}€
                    </Text>
                  </Text>
                ) : null}

                <Text style={modalStyles.label}>📝 Bilješke</Text>
                <TextInput
                  style={[modalStyles.input, { minHeight: 80, textAlignVertical: "top" }]}
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  placeholder="npr. dolaze u 16h, traže parking, 2 odraslih + 1 dijete"
                  placeholderTextColor="#94A3B8"
                  testID="res-notes"
                />

                <View style={{ height: 12 }} />

                <TouchableOpacity style={modalStyles.cta} onPress={handleSave} testID="res-save">
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text style={modalStyles.ctaText}>
                    {editingId ? "Spremi promjene" : "Dodaj rezervaciju"}
                  </Text>
                </TouchableOpacity>

                {editingId ? (
                  <TouchableOpacity
                    style={modalStyles.deleteBtn}
                    onPress={() => {
                      const r = reservations.find((x) => x.id === editingId);
                      if (r) handleDelete(r);
                    }}
                    testID="res-delete"
                  >
                    <Ionicons name="trash" size={18} color="#DC2626" />
                    <Text style={modalStyles.deleteText}>Obriši rezervaciju</Text>
                  </TouchableOpacity>
                ) : null}
              </ScrollView>
            </KeyboardAvoidingView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Inline date picker (mini calendar) */}
      <Modal
        transparent
        animationType="fade"
        visible={datePickerFor !== null}
        onRequestClose={() => setDatePickerFor(null)}
      >
        <Pressable style={modalStyles.backdrop} onPress={() => setDatePickerFor(null)}>
          <Pressable style={modalStyles.pickerSheet} onPress={() => {}}>
            <Text style={modalStyles.title}>
              {datePickerFor === "in" ? "Odaberi datum prijave" : "Odaberi datum odjave"}
            </Text>
            <Calendar
              firstDay={1}
              minDate={datePickerFor === "out" ? addDays(checkIn, 1) : undefined}
              current={datePickerFor === "in" ? checkIn : checkOut}
              markedDates={{
                [datePickerFor === "in" ? checkIn : checkOut]: {
                  selected: true,
                  selectedColor: "#2563EB",
                },
              }}
              onDayPress={(d: DateData) => {
                if (datePickerFor === "in") {
                  setCheckIn(d.dateString);
                  if (compareDate(d.dateString, checkOut) >= 0) {
                    setCheckOut(addDays(d.dateString, 1));
                  }
                } else {
                  setCheckOut(d.dateString);
                }
                setDatePickerFor(null);
              }}
              theme={{
                arrowColor: "#2563EB",
                todayTextColor: "#2563EB",
              }}
            />
            <TouchableOpacity
              style={[modalStyles.cta, { marginTop: 8 }]}
              onPress={() => setDatePickerFor(null)}
            >
              <Text style={modalStyles.ctaText}>Zatvori</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ----------------- Reservation card -----------------
function ReservationItem({
  r,
  onPress,
  showRange,
}: {
  r: Reservation;
  onPress: () => void;
  showRange?: boolean;
}) {
  const nights = Math.max(1, daysBetween(r.checkIn, r.checkOut));
  return (
    <TouchableOpacity style={styles.resItem} onPress={onPress} testID={`res-item-${r.id}`}>
      <View style={styles.resAvatar}>
        <Text style={styles.resAvatarText}>{r.guestName.charAt(0).toUpperCase() || "?"}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.resName} numberOfLines={1}>
          {r.guestName}
        </Text>
        <Text style={styles.resMeta}>
          {showRange
            ? `${formatNice(r.checkIn)} → ${formatNice(r.checkOut)}`
            : `Prijava ${formatNice(r.checkIn)} • Odjava ${formatNice(r.checkOut)}`}
        </Text>
        <Text style={styles.resMeta}>
          🌙 {nights} {nights === 1 ? "noć" : "noći"}
          {r.notes ? `  •  📝 ${r.notes}` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.resPrice}>
          {r.price ? `${(r.price * nights).toFixed(0)}€` : "—"}
        </Text>
        {r.price ? (
          <Text style={styles.resPriceSub}>
            {r.price.toFixed(0)}€ × {nights}
          </Text>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
      </View>
    </TouchableOpacity>
  );
}

// ----------------- Styles -----------------
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
  },
  h1: { fontSize: 24, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: "#64748B", marginTop: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  calWrap: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingBottom: 12,
    overflow: "hidden",
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 8,
    paddingTop: 4,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
  },
  legendText: { fontSize: 12, color: "#64748B", fontWeight: "600" },
  expoGoBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderColor: "#FCD34D",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 12,
  },
  expoGoText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E",
    fontWeight: "600",
    lineHeight: 17,
  },
  statsRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 16,
  },
  statCard: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 16,
    alignItems: "center",
  },
  statValue: { fontSize: 20, fontWeight: "800" },
  statLabel: { fontSize: 11, color: "#475569", fontWeight: "700", marginTop: 2, textAlign: "center" },
  section: { paddingHorizontal: 16, marginTop: 22 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 4,
  },
  smallBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  emptyDay: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  emptyDayText: { color: "#475569", fontSize: 13, fontWeight: "600", flex: 1 },
  resItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  resAvatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  resAvatarText: { color: "#2563EB", fontWeight: "800", fontSize: 16 },
  resName: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  resMeta: { fontSize: 12, color: "#64748B", marginTop: 2, fontWeight: "600" },
  resPrice: { fontSize: 16, fontWeight: "800", color: "#047857" },
  resPriceSub: { fontSize: 10, color: "#64748B", fontWeight: "600", marginTop: 2 },
  fab: {
    position: "absolute",
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2563EB",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});

const modalStyles = StyleSheet.create({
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
  pickerSheet: {
    backgroundColor: "#FFFFFF",
    margin: 16,
    marginBottom: 24,
    borderRadius: 20,
    padding: 16,
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 4,
    backgroundColor: "#CBD5E1",
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 12,
    textAlign: "center",
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#0F172A",
  },
  dateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  dateBtnText: { fontSize: 14, fontWeight: "700", color: "#1D4ED8" },
  nightsHint: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    marginTop: 8,
    textAlign: "center",
  },
  totalHint: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    marginTop: 8,
    textAlign: "center",
    backgroundColor: "#ECFDF5",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
    marginTop: 8,
  },
  ctaText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FEF2F2",
  },
  deleteText: { color: "#DC2626", fontSize: 14, fontWeight: "700" },
});
