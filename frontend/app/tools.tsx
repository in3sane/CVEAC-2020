import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  Platform,
  Linking,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import DateTimePicker from "@react-native-community/datetimepicker";
import { API, getSessionToken } from "../src/api";
import PaywallModal from "../src/PaywallModal";

type ToolKey = "templates" | "reply" | "titles" | "hashtags" | "lastminute" | "score";

const TOOLS: { k: ToolKey; label: string; icon: keyof typeof import("@expo/vector-icons").Ionicons.glyphMap; emoji: string }[] = [
  { k: "templates", label: "Templates", icon: "document-text", emoji: "📝" },
  { k: "reply", label: "Brzi odgovori", icon: "chatbubbles", emoji: "💬" },
  { k: "lastminute", label: "Last Minute", icon: "flame", emoji: "🔥" },
  { k: "titles", label: "Naslovi", icon: "trophy", emoji: "🏆" },
  { k: "hashtags", label: "Hashtagovi", icon: "pricetags", emoji: "#️⃣" },
  { k: "score", label: "Score", icon: "speedometer", emoji: "📊" },
];

const INSTANT_TEMPLATES = [
  {
    id: "avail",
    name: "Dostupnost",
    body: "Pozdrav [ime]! 👋\n\nSmještaj je dostupan u terminu [datum]. Slobodno mi javite ako trebate dodatne informacije.\n\nLijep pozdrav,\n[domacin]",
    fields: [
      { k: "ime", label: "Ime gosta", ph: "Ana" },
      { k: "datum", label: "Termin", ph: "15.7. - 22.7.2026" },
      { k: "domacin", label: "Vaše ime", ph: "Marko" },
    ],
  },
  {
    id: "price",
    name: "Cijena",
    body: "Pozdrav [ime]! 🌞\n\nCijena za [broj] osoba u terminu [datum] iznosi [cijena]€ ukupno (smještajna pristojba uključena).\n\nVeselim se Vašoj rezervaciji!\n[domacin]",
    fields: [
      { k: "ime", label: "Ime gosta", ph: "Ana" },
      { k: "broj", label: "Broj osoba", ph: "4" },
      { k: "datum", label: "Termin", ph: "15.7. - 22.7." },
      { k: "cijena", label: "Cijena (€)", ph: "850" },
      { k: "domacin", label: "Vaše ime", ph: "Marko" },
    ],
  },
  {
    id: "confirm",
    name: "Potvrda rezervacije",
    body: "Pozdrav [ime]! ✅\n\nPotvrđujem rezervaciju za [broj] osoba u terminu [datum]. Ukupna cijena je [cijena]€.\n\nDetalje za check-in šaljem dan prije dolaska.\n\nLijep pozdrav,\n[domacin]",
    fields: [
      { k: "ime", label: "Ime gosta", ph: "Ana" },
      { k: "broj", label: "Broj osoba", ph: "4" },
      { k: "datum", label: "Termin", ph: "15.7. - 22.7.2026" },
      { k: "cijena", label: "Cijena (€)", ph: "850" },
      { k: "domacin", label: "Vaše ime", ph: "Marko" },
    ],
  },
  {
    id: "checkin",
    name: "Check-in info",
    body: "Pozdrav [ime]! 🔑\n\nDobrodošli! Adresa smještaja je: [adresa]\nCheck-in je nakon [vrijeme]. Ključ ćete dobiti od [osoba] (tel. [tel]).\n\nUgodan boravak!\n[domacin]",
    fields: [
      { k: "ime", label: "Ime gosta", ph: "Ana" },
      { k: "adresa", label: "Adresa", ph: "Ulica 1, Split" },
      { k: "vrijeme", label: "Check-in vrijeme", ph: "15:00" },
      { k: "osoba", label: "Tko predaje ključ", ph: "domaćinica Marija" },
      { k: "tel", label: "Telefon", ph: "+385 91 123 4567" },
      { k: "domacin", label: "Vaše ime", ph: "Marko" },
    ],
  },
];

const REPLY_TYPES = [
  "Dostupnost", "Cijena", "Popust", "Check-in / Check-out",
  "Kućni ljubimci", "Lokacija", "Parking", "Potvrda rezervacije",
  "Poruka dobrodošlice", "Zahvala / review",
];
const TONES = ["Ljubazan", "Profesionalno", "Opušten", "Luksuzno"];
const REPLY_LANGS = [
  { k: "Hrvatski", flag: "🇭🇷" },
  { k: "Engleski", flag: "🇬🇧" },
  { k: "Njemački", flag: "🇩🇪" },
  { k: "Talijanski", flag: "🇮🇹" },
];

async function authedFetch(path: string, body: any) {
  const token = await getSessionToken();
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    const err: any = new Error(d.detail || "Greška.");
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export default function Tools() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [tool, setTool] = useState<ToolKey>("templates");

  // Template state
  const [tplId, setTplId] = useState<string>(INSTANT_TEMPLATES[0].id);
  const [tplVals, setTplVals] = useState<Record<string, string>>({});
  const tpl = INSTANT_TEMPLATES.find((t) => t.id === tplId)!;
  const filledTpl = (() => {
    let body = tpl.body;
    tpl.fields.forEach((f) => {
      const val = (tplVals[f.k] || "").trim();
      body = body.split(`[${f.k}]`).join(val || `[${f.k}]`);
    });
    return body;
  })();

  // Last minute
  const [lmDate, setLmDate] = useState("");
  const [lmDiscount, setLmDiscount] = useState("");
  const [lmNights, setLmNights] = useState("");
  const [lmNote, setLmNote] = useState("");
  const [lmText, setLmText] = useState("");

  // Translate
  const [translateOpen, setTranslateOpen] = useState(false);
  const [translations, setTranslations] = useState<{ hr?: string; en?: string; de?: string; it?: string }>({});
  const [translating, setTranslating] = useState(false);

  // Reply
  const [replyType, setReplyType] = useState(REPLY_TYPES[0]);
  const [tone, setTone] = useState("Ljubazan");
  const [language, setLanguage] = useState("Hrvatski");
  const [guestName, setGuestName] = useState("");
  const [arrive, setArrive] = useState("");
  const [depart, setDepart] = useState("");
  const [persons, setPersons] = useState("");
  const [price, setPrice] = useState("");
  const [extra, setExtra] = useState("");

  // Titles / Hashtags / Score share input
  const [description, setDescription] = useState("");

  // Outputs
  const [loading, setLoading] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<"" | "arrive" | "depart">("");
  const [replyText, setReplyText] = useState("");
  const [titles, setTitles] = useState<string[]>([]);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [keywords, setKeywords] = useState("");
  const [scoreResult, setScoreResult] = useState<any>(null);

  const formatDate = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;

  const onPickDate = (event: any, date?: Date) => {
    // Android closes itself; iOS stays open
    if (Platform.OS !== "ios") setPickerMode("");
    if (!date) return;
    if (pickerMode === "arrive") setArrive(formatDate(date));
    if (pickerMode === "depart") setDepart(formatDate(date));
  };

  const reset = () => {
    setReplyText("");
    setTitles([]);
    setHashtags([]);
    setKeywords("");
    setScoreResult(null);
  };

  const handleGenerate = async () => {
    setLoading(true);
    reset();
    try {
      if (tool === "reply") {
        const r = await authedFetch("/tools/quick-reply", {
          type: replyType, tone, language, guest_name: guestName,
          arrive, depart, persons, price, extra,
        });
        setReplyText(r.text);
      } else if (tool === "titles") {
        const r = await authedFetch("/tools/titles", { description, language });
        setTitles(r.titles || []);
      } else if (tool === "hashtags") {
        const r = await authedFetch("/tools/hashtags", { description, language });
        setHashtags(r.hashtags || []);
        setKeywords(r.keywords || "");
      } else if (tool === "score") {
        const r = await authedFetch("/tools/score", { text: description });
        setScoreResult(r);
      }
    } catch (e: any) {
      if (e?.status === 402) {
        Alert.alert("Iskoristili ste limit", "Otvorite Premium za neograničene generacije.", [
          { text: "U redu", onPress: () => router.replace("/") },
        ]);
      } else {
        Alert.alert("Greška", e?.message || "Greška pri generiranju.");
      }
    } finally {
      setLoading(false);
    }
  };

  const copy = async (t: string) => {
    await Clipboard.setStringAsync(t);
    Alert.alert("Kopirano", "Tekst je kopiran u clipboard.");
  };

  const shareText = async (t: string) => {
    if (Platform.OS === "web" && (navigator as any).share) {
      try { await (navigator as any).share({ text: t }); return; } catch { /* ignore */ }
    }
    if (Platform.OS === "web") {
      await Clipboard.setStringAsync(t);
      Alert.alert("Kopirano", "Tekst je kopiran — možete ga zalijepiti u Instagram/Facebook.");
      return;
    }
    try {
      await Share.share({ message: t });
    } catch (e: any) {
      Alert.alert("Greška", e?.message || "Sharing nije moguć.");
    }
  };

  const openInstagram = async () => {
    const url = Platform.OS === "ios" ? "instagram://app" : "https://www.instagram.com/";
    const can = await Linking.canOpenURL(url);
    Linking.openURL(can ? url : "https://www.instagram.com/");
  };

  // Score helpers
  const scoreColor = (n: number) => (n >= 80 ? "#10B981" : n >= 60 ? "#F59E0B" : "#EF4444");

  return (
    <View style={[s.c, { paddingTop: insets.top + 12, paddingBottom: insets.bottom }]}>
      <View style={s.header}>
        <TouchableOpacity style={s.iconBtn} onPress={() => router.back()} testID="tools-back">
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={s.h1}>🧰 AI Alati</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Tool tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tabsRow}>
        {TOOLS.map((t) => {
          const sel = tool === t.k;
          return (
            <TouchableOpacity
              key={t.k}
              style={[s.tab, sel && s.tabSel]}
              onPress={() => { setTool(t.k); reset(); }}
              testID={`tool-tab-${t.k}`}
            >
              <Text style={s.tabEmoji}>{t.emoji}</Text>
              <Text style={[s.tabText, sel && s.tabTextSel]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        {/* TEMPLATES (offline, no AI) */}
        {tool === "templates" && (
          <View>
            <Text style={s.label}>Odaberi template</Text>
            <View style={s.chipRow}>
              {INSTANT_TEMPLATES.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[s.pill, tplId === t.id && s.pillSel]}
                  onPress={() => { setTplId(t.id); setTplVals({}); }}
                >
                  <Text style={[s.pillText, tplId === t.id && s.pillTextSel]}>{t.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {tpl.fields.map((f) => (
              <View key={f.k}>
                <Text style={s.label}>{f.label}</Text>
                <TextInput
                  style={s.input}
                  value={tplVals[f.k] || ""}
                  onChangeText={(v) => setTplVals({ ...tplVals, [f.k]: v })}
                  placeholder={f.ph}
                  placeholderTextColor="#94A3B8"
                />
              </View>
            ))}
            <View style={s.outBox}>
              <Text style={s.subTitle}>👁️ Preview (offline, bez AI)</Text>
              <Text selectable style={s.outText}>{filledTpl}</Text>
              <View style={s.outActions}>
                <TouchableOpacity style={s.smallBtn} onPress={() => copy(filledTpl)}>
                  <Ionicons name="copy" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Kopiraj</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.smallBtn} onPress={() => shareText(filledTpl)}>
                  <Ionicons name="share-social" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Pošalji</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* LAST MINUTE */}
        {tool === "lastminute" && (
          <View>
            <Text style={s.label}>📅 Datum</Text>
            <TextInput style={s.input} value={lmDate} onChangeText={setLmDate} placeholder="ovaj vikend, 14-16.6." placeholderTextColor="#94A3B8" />
            <View style={s.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>💸 Popust %</Text>
                <TextInput style={s.input} value={lmDiscount} onChangeText={setLmDiscount} placeholder="20" placeholderTextColor="#94A3B8" keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>🌙 Br. noći</Text>
                <TextInput style={s.input} value={lmNights} onChangeText={setLmNights} placeholder="3" placeholderTextColor="#94A3B8" keyboardType="numeric" />
              </View>
            </View>
            <Text style={s.label}>📝 Posebna napomena (opc.)</Text>
            <TextInput style={[s.input, { minHeight: 70 }]} value={lmNote} onChangeText={setLmNote} placeholder="npr. uključen welcome paket vina..." placeholderTextColor="#94A3B8" multiline />
            <Text style={s.label}>🌍 Jezik</Text>
            <View style={s.chipRow}>
              {REPLY_LANGS.map((l) => (
                <TouchableOpacity key={l.k} style={[s.pill, language === l.k && s.pillSel]} onPress={() => setLanguage(l.k)}>
                  <Text style={[s.pillText, language === l.k && s.pillTextSel]}>{l.flag} {l.k}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!!lmText && (
              <View style={s.outBox} testID="lm-output">
                <Text selectable style={s.outText}>{lmText}</Text>
                <View style={s.outActions}>
                  <TouchableOpacity style={s.smallBtn} onPress={() => copy(lmText)}><Ionicons name="copy" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Kopiraj</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={() => shareText(lmText)}><Ionicons name="share-social" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Pošalji</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={() => translateText(lmText)}>
                    {translating ? <ActivityIndicator size="small" color="#2563EB" /> : <><Ionicons name="language" size={16} color="#2563EB" /><Text style={s.smallBtnText}>4 jezika</Text></>}
                  </TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={handleGenerate}><Ionicons name="refresh" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Regeneriraj</Text></TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        {/* REPLY */}
        {tool === "reply" && (
          <View>
            <Text style={s.label}>Tip poruke</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {REPLY_TYPES.map((t) => (
                <TouchableOpacity key={t} style={[s.pill, replyType === t && s.pillSel]} onPress={() => setReplyType(t)}>
                  <Text style={[s.pillText, replyType === t && s.pillTextSel]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={s.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Ime gosta (opc.)</Text>
                <TextInput style={s.input} value={guestName} onChangeText={setGuestName} placeholder="npr. Ana" placeholderTextColor="#94A3B8" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Br. osoba</Text>
                <TextInput style={s.input} value={persons} onChangeText={setPersons} placeholder="4" placeholderTextColor="#94A3B8" keyboardType="numeric" />
              </View>
            </View>
            <View style={s.rowInputs}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>📅 Dolazak</Text>
                {Platform.OS === "web" ? (
                  // @ts-expect-error: web-only HTML input
                  <input
                    type="date"
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderColor: "#E2E8F0",
                      borderWidth: 1,
                      borderRadius: 14,
                      padding: 12,
                      fontSize: 14,
                      color: "#0F172A",
                      width: "100%",
                      boxSizing: "border-box",
                      fontFamily: "inherit",
                    }}
                    value={
                      arrive && /^\d{2}\.\d{2}\.\d{4}/.test(arrive)
                        ? arrive.split(".").reverse().slice(1).reverse().reverse().join("-").replace(/^(\d{4})-(\d{2})-(\d{2}).*/, "$1-$2-$3")
                        : ""
                    }
                    onChange={(e: any) => {
                      const v = e.target.value;
                      if (!v) { setArrive(""); return; }
                      const [y, m, d] = v.split("-");
                      setArrive(`${d}.${m}.${y}.`);
                    }}
                  />
                ) : (
                  <TouchableOpacity style={s.input} onPress={() => setPickerMode("arrive")} testID="arrive-picker">
                    <Text style={[s.inputText, !arrive && { color: "#94A3B8" }]}>{arrive || "Odaberi datum"}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>📅 Odlazak</Text>
                {Platform.OS === "web" ? (
                  // @ts-expect-error: web-only HTML input
                  <input
                    type="date"
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderColor: "#E2E8F0",
                      borderWidth: 1,
                      borderRadius: 14,
                      padding: 12,
                      fontSize: 14,
                      color: "#0F172A",
                      width: "100%",
                      boxSizing: "border-box",
                      fontFamily: "inherit",
                    }}
                    value={
                      depart && /^\d{2}\.\d{2}\.\d{4}/.test(depart)
                        ? depart.split(".").reverse().slice(1).reverse().reverse().join("-").replace(/^(\d{4})-(\d{2})-(\d{2}).*/, "$1-$2-$3")
                        : ""
                    }
                    onChange={(e: any) => {
                      const v = e.target.value;
                      if (!v) { setDepart(""); return; }
                      const [y, m, d] = v.split("-");
                      setDepart(`${d}.${m}.${y}.`);
                    }}
                  />
                ) : (
                  <TouchableOpacity style={s.input} onPress={() => setPickerMode("depart")} testID="depart-picker">
                    <Text style={[s.inputText, !depart && { color: "#94A3B8" }]}>{depart || "Odaberi datum"}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
            <Text style={s.label}>Cijena (opc.)</Text>
            <TextInput style={s.input} value={price} onChangeText={setPrice} placeholder="120€/noć" placeholderTextColor="#94A3B8" />

            <Text style={s.label}>Dodatne napomene (opc.)</Text>
            <TextInput style={[s.input, { minHeight: 70 }]} value={extra} onChangeText={setExtra} placeholder="npr. dolaze s djetetom..." placeholderTextColor="#94A3B8" multiline />

            <Text style={s.label}>Ton</Text>
            <View style={s.chipRow}>
              {TONES.map((t) => (
                <TouchableOpacity key={t} style={[s.pill, tone === t && s.pillSel]} onPress={() => setTone(t)}>
                  <Text style={[s.pillText, tone === t && s.pillTextSel]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.label}>Jezik</Text>
            <View style={s.chipRow}>
              {REPLY_LANGS.map((l) => (
                <TouchableOpacity key={l.k} style={[s.pill, language === l.k && s.pillSel]} onPress={() => setLanguage(l.k)}>
                  <Text style={[s.pillText, language === l.k && s.pillTextSel]}>{l.flag} {l.k}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {!!replyText && (
              <View style={s.outBox} testID="reply-output">
                <Text selectable style={s.outText}>{replyText}</Text>
                <View style={s.outActions}>
                  <TouchableOpacity style={s.smallBtn} onPress={() => copy(replyText)}><Ionicons name="copy" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Kopiraj</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={() => shareText(replyText)}><Ionicons name="share-social" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Pošalji</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={() => translateText(replyText)}>
                    {translating ? <ActivityIndicator size="small" color="#2563EB" /> : <><Ionicons name="language" size={16} color="#2563EB" /><Text style={s.smallBtnText}>4 jezika</Text></>}
                  </TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={handleGenerate}><Ionicons name="refresh" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Regeneriraj</Text></TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        {/* TITLES / HASHTAGS / SCORE — share description */}
        {(tool === "titles" || tool === "hashtags" || tool === "score") && (
          <View>
            <Text style={s.label}>{tool === "score" ? "Tekst za analizu" : "Kratki opis smještaja / oglasa"}</Text>
            <TextInput
              style={[s.input, { minHeight: tool === "score" ? 160 : 120 }]}
              value={description}
              onChangeText={setDescription}
              placeholder={tool === "score" ? "Zalijepi tekst oglasa za analizu..." : "npr. Apartman u Splitu, 50m do plaže, bazen, 4 osobe..."}
              placeholderTextColor="#94A3B8"
              multiline
              testID="tool-input"
            />
            {tool !== "score" && (
              <>
                <Text style={s.label}>Jezik</Text>
                <View style={s.chipRow}>
                  {REPLY_LANGS.map((l) => (
                    <TouchableOpacity key={l.k} style={[s.pill, language === l.k && s.pillSel]} onPress={() => setLanguage(l.k)}>
                      <Text style={[s.pillText, language === l.k && s.pillTextSel]}>{l.flag} {l.k}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {tool === "titles" && titles.length > 0 && (
              <View style={s.outBox} testID="titles-output">
                {titles.map((t, i) => (
                  <View key={i} style={s.titleRow}>
                    <View style={s.titleNum}><Text style={s.titleNumText}>{i + 1}</Text></View>
                    <Text style={s.titleText}>{t}</Text>
                    <TouchableOpacity onPress={() => copy(t)}>
                      <Ionicons name="copy-outline" size={18} color="#2563EB" />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={[s.smallBtn, { alignSelf: "center", marginTop: 8 }]} onPress={() => copy(titles.join("\n"))}>
                  <Text style={s.smallBtnText}>Kopiraj sve</Text>
                </TouchableOpacity>
              </View>
            )}

            {tool === "hashtags" && hashtags.length > 0 && (
              <View style={s.outBox} testID="hashtags-output">
                <Text style={s.subTitle}>📌 Hashtagovi</Text>
                <Text selectable style={[s.outText, { lineHeight: 24 }]}>{hashtags.join(" ")}</Text>
                {!!keywords && (
                  <>
                    <Text style={[s.subTitle, { marginTop: 12 }]}>🔍 SEO ključne riječi</Text>
                    <Text selectable style={s.outText}>{keywords}</Text>
                  </>
                )}
                <View style={s.outActions}>
                  <TouchableOpacity style={s.smallBtn} onPress={() => copy(hashtags.join(" "))}><Ionicons name="copy" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Kopiraj #</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={() => shareText(hashtags.join(" "))}><Ionicons name="share-social" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Pošalji</Text></TouchableOpacity>
                  <TouchableOpacity style={s.smallBtn} onPress={openInstagram}><Ionicons name="logo-instagram" size={16} color="#2563EB" /><Text style={s.smallBtnText}>Otvori IG</Text></TouchableOpacity>
                </View>
              </View>
            )}

            {tool === "score" && scoreResult && (
              <View style={s.outBox} testID="score-output">
                <View style={{ alignItems: "center", marginBottom: 12 }}>
                  <Text style={[s.scoreNum, { color: scoreColor(scoreResult.score || 0) }]}>{scoreResult.score || 0}<Text style={s.scoreOf}>/100</Text></Text>
                  <Text style={s.scoreLabel}>Score oglasa</Text>
                </View>
                <View style={s.checkGrid}>
                  {[
                    ["Dužina opisa", scoreResult.length_ok],
                    ["Ključne riječi", scoreResult.has_keywords],
                    ["Emocionalni ton", scoreResult.emotional_tone],
                    ["Poziv na akciju", scoreResult.has_cta],
                  ].map(([lbl, ok]: any) => (
                    <View key={lbl} style={s.checkItem}>
                      <Ionicons name={ok ? "checkmark-circle" : "close-circle"} size={18} color={ok ? "#10B981" : "#EF4444"} />
                      <Text style={s.checkText}>{lbl}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[s.subTitle, { marginTop: 16 }]}>💡 Savjeti</Text>
                {(scoreResult.tips || []).map((tip: string, i: number) => (
                  <View key={i} style={s.tipRow}>
                    <Text style={s.tipBullet}>•</Text>
                    <Text style={s.tipText}>{tip}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <View style={s.footer}>
        <TouchableOpacity
          style={[s.cta, loading && { opacity: 0.7 }]}
          onPress={handleGenerate}
          disabled={loading}
          testID="tool-generate-btn"
        >
          {loading ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <Ionicons name="sparkles" size={20} color="#FFFFFF" />
              <Text style={s.ctaText}>Generiraj</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Native date picker */}
      {pickerMode !== "" && Platform.OS !== "web" && (
        Platform.OS === "ios" ? (
          <Modal transparent animationType="slide" visible onRequestClose={() => setPickerMode("")}>
            <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
              <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 }}>
                <DateTimePicker
                  value={new Date()}
                  mode="date"
                  display="spinner"
                  onChange={onPickDate}
                  minimumDate={new Date()}
                />
                <TouchableOpacity style={s.cta} onPress={() => setPickerMode("")}>
                  <Text style={s.ctaText}>Spremi</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={new Date()}
            mode="date"
            display="default"
            onChange={onPickDate}
            minimumDate={new Date()}
          />
        )
      )}

      <PaywallModal visible={paywallOpen} onClose={() => setPaywallOpen(false)} />

      {/* Translations modal */}
      <Modal transparent animationType="slide" visible={translateOpen} onRequestClose={() => setTranslateOpen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.5)" }}>
          <View style={{ backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "85%" }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: "#0F172A" }}>🌍 Prijevodi (4 jezika)</Text>
              <TouchableOpacity onPress={() => setTranslateOpen(false)}>
                <Ionicons name="close" size={26} color="#0F172A" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[
                { k: "hr", flag: "🇭🇷", name: "Hrvatski" },
                { k: "en", flag: "🇬🇧", name: "Engleski" },
                { k: "de", flag: "🇩🇪", name: "Njemački" },
                { k: "it", flag: "🇮🇹", name: "Talijanski" },
              ].map((l) => {
                const t = (translations as any)[l.k] || "";
                if (!t) return null;
                return (
                  <View key={l.k} style={{ marginBottom: 14, padding: 14, backgroundColor: "#F8FAFC", borderRadius: 14, borderColor: "#E2E8F0", borderWidth: 1 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: "#0F172A" }}>{l.flag}  {l.name}</Text>
                      <TouchableOpacity style={s.smallBtn} onPress={() => copy(t)}>
                        <Ionicons name="copy" size={14} color="#2563EB" /><Text style={s.smallBtnText}>Kopiraj</Text>
                      </TouchableOpacity>
                    </View>
                    <Text selectable style={{ fontSize: 13, color: "#0F172A", lineHeight: 20 }}>{t}</Text>
                  </View>
                );
              })}
              <TouchableOpacity
                style={[s.cta, { marginTop: 4, marginBottom: 18 }]}
                onPress={() => copy(`🇭🇷 ${translations.hr || ""}\n\n🇬🇧 ${translations.en || ""}\n\n🇩🇪 ${translations.de || ""}\n\n🇮🇹 ${translations.it || ""}`)}
              >
                <Ionicons name="copy" size={20} color="#FFFFFF" />
                <Text style={s.ctaText}>Kopiraj sve jezike</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  c: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  h1: { fontSize: 22, fontWeight: "800", color: "#0F172A", letterSpacing: -0.5 },
  iconBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  tabsRow: { gap: 8, paddingBottom: 4, paddingHorizontal: 4 },
  tab: { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 6 },
  tabSel: { backgroundColor: "#0F172A", borderColor: "#0F172A" },
  tabEmoji: { fontSize: 16 },
  tabText: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  tabTextSel: { color: "#FFFFFF" },
  body: { paddingTop: 12, paddingBottom: 100 },
  label: { fontSize: 12, fontWeight: "700", color: "#64748B", textTransform: "uppercase", letterSpacing: 0.4, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: "#0F172A", justifyContent: "center", minHeight: 46 },
  inputText: { fontSize: 14, color: "#0F172A" },
  rowInputs: { flexDirection: "row", gap: 10 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  pillSel: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  pillText: { fontSize: 12, color: "#2563EB", fontWeight: "700" },
  pillTextSel: { color: "#FFFFFF" },
  outBox: { marginTop: 18, backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", borderWidth: 1, borderRadius: 16, padding: 14 },
  outText: { fontSize: 14, color: "#0F172A", lineHeight: 21 },
  outActions: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  smallBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#FFFFFF", borderColor: "#BFDBFE", borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  smallBtnText: { color: "#2563EB", fontSize: 12, fontWeight: "700" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomColor: "#E2E8F0", borderBottomWidth: 1 },
  titleNum: { width: 24, height: 24, borderRadius: 8, backgroundColor: "#2563EB", alignItems: "center", justifyContent: "center" },
  titleNumText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  titleText: { flex: 1, fontSize: 14, color: "#0F172A", fontWeight: "600" },
  subTitle: { fontSize: 13, fontWeight: "700", color: "#0F172A", marginBottom: 6 },
  scoreNum: { fontSize: 56, fontWeight: "800", letterSpacing: -2 },
  scoreOf: { fontSize: 22, fontWeight: "700", color: "#94A3B8" },
  scoreLabel: { fontSize: 13, color: "#64748B", fontWeight: "600" },
  checkGrid: { flexDirection: "row", flexWrap: "wrap" },
  checkItem: { flexBasis: "50%", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 },
  checkText: { fontSize: 13, color: "#0F172A", fontWeight: "600" },
  tipRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  tipBullet: { color: "#2563EB", fontWeight: "800" },
  tipText: { flex: 1, fontSize: 13, color: "#0F172A", lineHeight: 19 },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 16, paddingBottom: 20, backgroundColor: "rgba(255,255,255,0.95)", borderTopColor: "#F1F5F9", borderTopWidth: 1 },
  cta: { backgroundColor: "#2563EB", paddingVertical: 16, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
