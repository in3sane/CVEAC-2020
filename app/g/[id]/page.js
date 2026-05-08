'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Wifi, Copy, MapPin, Sparkles, Phone, BookOpen, Sun, ChefHat, Waves, Martini,
  Camera, Bike, ShoppingBag, Music, Gem, Send, KeyRound, Compass, ChevronRight,
  ArrowLeft, AlertTriangle, Star, Globe2, Check, Home,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import api from '@/lib/api'
import { I18N, LANGUAGES, getInitialLang } from '@/lib/i18n'
import { copyToClipboard } from '@/lib/clipboard'

const REC_META = {
  restaurants: { icon: ChefHat },
  beaches: { icon: Waves },
  bars: { icon: Martini },
  attractions: { icon: Camera },
  activities: { icon: Bike },
  shops: { icon: ShoppingBag },
  nightlife: { icon: Music },
  hiddenGems: { icon: Gem },
}

const REC_LABELS = {
  en: { restaurants: 'Restaurants', beaches: 'Beaches', bars: 'Bars', attractions: 'Attractions', activities: 'Activities', shops: 'Shops', nightlife: 'Nightlife', hiddenGems: 'Hidden Gems' },
  hr: { restaurants: 'Restorani', beaches: 'Plaže', bars: 'Barovi', attractions: 'Atrakcije', activities: 'Aktivnosti', shops: 'Trgovine', nightlife: 'Noćni život', hiddenGems: 'Skrivena mjesta' },
  de: { restaurants: 'Restaurants', beaches: 'Strände', bars: 'Bars', attractions: 'Sehenswürdigkeiten', activities: 'Aktivitäten', shops: 'Geschäfte', nightlife: 'Nachtleben', hiddenGems: 'Geheimtipps' },
  it: { restaurants: 'Ristoranti', beaches: 'Spiagge', bars: 'Bar', attractions: 'Attrazioni', activities: 'Attività', shops: 'Negozi', nightlife: 'Vita notturna', hiddenGems: 'Posti nascosti' },
  fr: { restaurants: 'Restaurants', beaches: 'Plages', bars: 'Bars', attractions: 'Attractions', activities: 'Activités', shops: 'Boutiques', nightlife: 'Vie nocturne', hiddenGems: 'Lieux secrets' },
  es: { restaurants: 'Restaurantes', beaches: 'Playas', bars: 'Bares', attractions: 'Atracciones', activities: 'Actividades', shops: 'Tiendas', nightlife: 'Vida nocturna', hiddenGems: 'Lugares secretos' },
}

function getSessionId() {
  if (typeof window === 'undefined') return 'srv'
  let s = sessionStorage.getItem('sp-session')
  if (!s) { s = crypto.randomUUID(); sessionStorage.setItem('sp-session', s) }
  return s
}

function GuestPage() {
  const { id } = useParams()
  const [rawProperty, setProperty] = useState(null)
  const [error, setError] = useState(null)
  const [view, setView] = useState('home')
  const [activeCat, setActiveCat] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [lang, setLang] = useState('en')
  const [translation, setTranslation] = useState(null)
  const [translating, setTranslating] = useState(false)
  const t = I18N[lang]

  // Pull host plan capabilities (set after fetch). Defaults assume PRO until property loads.
  const aiEnabled = rawProperty?.capabilities?.aiConcierge !== false
  const multilingualEnabled = rawProperty?.capabilities?.multilingual !== false

  useEffect(() => {
    // Only auto-detect language for hosts that have multilingual enabled.
    if (multilingualEnabled) setLang(getInitialLang())
    else setLang('en')
  }, [multilingualEnabled])

  const changeLang = (code) => {
    setLang(code)
    if (typeof window !== 'undefined') localStorage.setItem('sp-lang', code)
  }

  useEffect(() => {
    api(`public/properties/${id}`)
      .then(({ property }) => setProperty(property))
      .catch(e => setError(e.message))
  }, [id])

  useEffect(() => {
    if (!rawProperty) return
    api(`public/properties/${id}/event`, { method: 'POST', body: { type: 'scan' } }).catch(() => {})
  }, [rawProperty?.id])

  // Fetch & cache AI translation of host content whenever language changes.
  useEffect(() => {
    if (!rawProperty || !multilingualEnabled) { setTranslation(null); return }
    if (lang === 'en') { setTranslation(null); return }
    let cancelled = false
    setTranslating(true)
    api(`public/properties/${id}/translate?lang=${lang}`, { timeout: 90000 })
      .then(res => { if (!cancelled) setTranslation(res?.translation || null) })
      .catch(() => { if (!cancelled) setTranslation(null) })
      .finally(() => { if (!cancelled) setTranslating(false) })
    return () => { cancelled = true }
  }, [lang, rawProperty?.id, multilingualEnabled, id])

  // Merge translated strings on top of the original property document.
  const property = useMemo(() => {
    if (!rawProperty) return rawProperty
    if (!translation || lang === 'en') return rawProperty
    const tr = translation
    const merged = { ...rawProperty }
    for (const k of ['description', 'houseRules', 'parking', 'checkIn', 'checkOut']) {
      if (typeof tr[k] === 'string' && tr[k].trim()) merged[k] = tr[k]
    }
    if (Array.isArray(tr.appliances) && Array.isArray(rawProperty.appliances)) {
      merged.appliances = rawProperty.appliances.map((a, i) => ({
        ...a,
        title: tr.appliances[i]?.title || a.title,
        instructions: tr.appliances[i]?.instructions || a.instructions,
      }))
    }
    if (Array.isArray(tr.houseKnowledge) && Array.isArray(rawProperty.houseKnowledge)) {
      merged.houseKnowledge = rawProperty.houseKnowledge.map((k, i) => ({
        ...k,
        title: tr.houseKnowledge[i]?.title || k.title,
        content: tr.houseKnowledge[i]?.content || k.content,
      }))
    }
    if (Array.isArray(tr.faq) && Array.isArray(rawProperty.faq)) {
      merged.faq = rawProperty.faq.map((f, i) => ({
        q: tr.faq[i]?.q || f.q,
        a: tr.faq[i]?.a || f.a,
      }))
    }
    if (Array.isArray(tr.emergencyContacts) && Array.isArray(rawProperty.emergencyContacts)) {
      merged.emergencyContacts = rawProperty.emergencyContacts.map((c, i) => ({
        ...c,
        name: tr.emergencyContacts[i]?.name || c.name,
      }))
    }
    if (tr.recommendations && rawProperty.recommendations) {
      const mergedRecs = { ...rawProperty.recommendations }
      for (const cat of Object.keys(tr.recommendations)) {
        if (!Array.isArray(rawProperty.recommendations[cat])) continue
        mergedRecs[cat] = rawProperty.recommendations[cat].map((r, i) => ({
          ...r,
          name: tr.recommendations[cat][i]?.name || r.name,
          description: tr.recommendations[cat][i]?.description || r.description,
        }))
      }
      merged.recommendations = mergedRecs
    }
    return merged
  }, [rawProperty, translation, lang])

  if (error) return <Centered>{t.invalidLink}</Centered>
  if (!property) return <Centered><div className="animate-pulse text-muted-foreground">{t.loading}</div></Centered>

  const photo = property.photos?.[0]
  const heroPhoto = photo || 'https://images.pexels.com/photos/31817160/pexels-photo-31817160.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=1200'

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-md mx-auto pb-32 relative">
        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Hero property={property} photo={heroPhoto} lang={lang} onLangChange={changeLang} t={t} multilingualEnabled={multilingualEnabled} translating={translating} />

              <div className="px-5 -mt-12 relative z-10">
                <Card className="rounded-3xl overflow-hidden shadow-xl">
                  <CardContent className="p-5">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">{t.welcomeTo}</div>
                    <h1 className="text-2xl font-semibold leading-tight mt-1">{property.name}</h1>
                    {property.location?.city && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="h-3.5 w-3.5" /> {[property.location.city, property.location.country].filter(Boolean).join(', ')}
                      </p>
                    )}
                    {property.description && (
                      <DescriptionWithMore text={property.description} lang={lang} />
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="px-5 mt-6 grid grid-cols-2 gap-3">
                <WifiTile property={property} t={t} />
                {aiEnabled && (
                  <ActionTile
                    icon={Sparkles}
                    label={t.aiConcierge}
                    sublabel={t.askExamples}
                    onClick={() => setChatOpen(true)}
                    accent
                  />
                )}
                {(property.houseRules || property.checkOut) && (
                  <ActionTile icon={BookOpen} label={t.houseBook} sublabel={t.rulesParkingMore} onClick={() => openSection('house-book')} />
                )}
                {((property.houseKnowledge || []).length > 0 || property.parking || (property.appliances || []).length > 0) && (
                  <ActionTile icon={Home} label={t.houseInfo || 'House info'} sublabel={t.houseInfoSub || 'Appliances, parking, more'} onClick={() => openSection('house-info')} />
                )}
                <ActionTile icon={Compass} label={t.localGuide} sublabel={t.hostsPicks} onClick={() => setView('guide')} />
                <ActionTile icon={Sun} label={t.weather} sublabel={t.todaysForecast} weather property={property} t={t} />
                <ActionTile icon={MapPin} label={t.map} sublabel={t.openInMaps} onClick={() => openMap(property)} />
                <ActionTile icon={Phone} label={t.contactHost} sublabel={t.tapToCall} onClick={() => callHost(property, t)} />
                <ActionTile icon={AlertTriangle} label={t.emergency} sublabel={t.importantNumbers} onClick={() => openSection('emergency')} />
              </div>

              {(property.faq || []).length > 0 && (
                <div className="px-5 mt-6">
                  <h3 className="font-semibold mb-2">{t.faq}</h3>
                  <Accordion type="single" collapsible className="bg-card rounded-2xl px-3">
                    {property.faq.map((f, i) => (
                      <AccordionItem key={i} value={`f${i}`} className="border-b last:border-0">
                        <AccordionTrigger className="text-left text-sm">{f.q}</AccordionTrigger>
                        <AccordionContent className="text-sm text-muted-foreground">{f.a}</AccordionContent>
                      </AccordionItem>
                    ))}
                  </Accordion>
                </div>
              )}

              <div className="px-5 mt-8 text-center text-xs text-muted-foreground">
                <Compass className="h-4 w-4 mx-auto mb-1" />
                {t.poweredBy}
              </div>
            </motion.div>
          )}

          {view === 'guide' && (
            <Guide property={property} t={t} lang={lang} onBack={() => setView('home')} onCategory={(k) => { setActiveCat(k); setView('cat') }} onAsk={() => setChatOpen(true)} />
          )}

          {view === 'cat' && (
            <CategoryView property={property} catKey={activeCat} t={t} lang={lang} onBack={() => setView('guide')} />
          )}
        </AnimatePresence>

        <SectionsModal property={property} t={t} lang={lang} />
      </div>

      <ConciergeSheet open={chatOpen} onClose={() => setChatOpen(false)} property={property} lang={lang} t={t} />
    </div>
  )
}

const READ_MORE_LABELS = {
  en: { readMore: 'Read more', showLess: 'Show less', translating: 'Translating…' },
  hr: { readMore: 'Pročitaj više', showLess: 'Pokaži manje', translating: 'Prevodim…' },
  de: { readMore: 'Mehr lesen', showLess: 'Weniger anzeigen', translating: 'Übersetze…' },
  it: { readMore: 'Leggi di più', showLess: 'Mostra meno', translating: 'Traduzione…' },
  fr: { readMore: 'Lire plus', showLess: 'Voir moins', translating: 'Traduction…' },
  es: { readMore: 'Leer más', showLess: 'Mostrar menos', translating: 'Traduciendo…' },
}

function DescriptionWithMore({ text, lang = 'en' }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  const labels = READ_MORE_LABELS[lang] || READ_MORE_LABELS.en
  const isLong = text.length > 220
  if (!isLong) {
    return <p className="text-sm mt-3 text-muted-foreground whitespace-pre-wrap leading-relaxed">{text}</p>
  }
  return (
    <div className="text-sm mt-3 text-muted-foreground leading-relaxed">
      <p className={`whitespace-pre-wrap ${open ? '' : 'line-clamp-3'}`}>{text}</p>
      <button
        onClick={() => setOpen(o => !o)}
        className="mt-1.5 text-foreground font-medium hover:underline"
      >
        {open ? labels.showLess : labels.readMore}
      </button>
    </div>
  )
}

function LanguageSwitcher({ lang, onChange, dark = true }) {
  const cur = LANGUAGES.find(l => l.code === lang) || LANGUAGES[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className={`text-xs px-2.5 py-1.5 rounded-full flex items-center gap-1.5 transition ${dark ? 'bg-black/30 backdrop-blur text-white hover:bg-black/40' : 'bg-secondary'}`}>
          <span className="text-base leading-none">{cur.flag}</span>
          <span className="font-medium">{cur.code.toUpperCase()}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-2xl">
        {LANGUAGES.map(l => (
          <DropdownMenuItem key={l.code} onClick={() => onChange(l.code)} className="rounded-xl gap-2">
            <span className="text-lg leading-none">{l.flag}</span>
            <span className="flex-1">{l.label}</span>
            {l.code === lang && <Check className="h-3.5 w-3.5" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Centered({ children }) {
  return <div className="min-h-screen flex items-center justify-center p-6 text-center">{children}</div>
}

function Hero({ property, photo, lang, onLangChange, t, multilingualEnabled = true, translating = false }) {
  const photos = property.photos?.length ? property.photos : [photo]
  const [idx, setIdx] = useState(0)
  useEffect(() => {
    if (photos.length < 2) return
    const tt = setInterval(() => setIdx(i => (i + 1) % photos.length), 4500)
    return () => clearInterval(tt)
  }, [photos.length])
  return (
    <div className="relative h-[58vh] min-h-[380px] overflow-hidden">
      <AnimatePresence mode="wait">
        <motion.img
          key={idx}
          src={photos[idx]}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2 }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-background" />
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
        <div className="bg-black/30 backdrop-blur text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5">
          <Compass className="h-3 w-3" /> StayPilot
        </div>
        <div className="flex items-center gap-2">
          {translating && (
            <div className="bg-black/30 backdrop-blur text-white text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              {(READ_MORE_LABELS[lang] || READ_MORE_LABELS.en).translating}
            </div>
          )}
          {multilingualEnabled && <LanguageSwitcher lang={lang} onChange={onLangChange} />}
        </div>
      </div>
      {photos.length > 1 && (
        <div className="absolute bottom-16 left-0 right-0 flex justify-center gap-1">
          {photos.map((_, i) => (
            <div key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/50'}`} />
          ))}
        </div>
      )}
    </div>
  )
}

function WifiTile({ property, t }) {
  const ssid = property.wifi?.ssid
  const pw = property.wifi?.password
  const copy = () => {
    if (!pw) return toast.info(t.noWifiYet)
    copyToClipboard(pw).then(ok => {
      if (ok) toast.success(t.passwordCopied)
      else toast.error('Could not copy — please copy manually')
    })
    api(`public/properties/${property.id}/event`, { method: 'POST', body: { type: 'wifi_copy' } }).catch(() => {})
  }
  return (
    <button onClick={copy} className="rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm">
      <Wifi className="h-5 w-5 mb-2 text-primary" />
      <div className="text-sm font-semibold">{t.wifi}</div>
      <div className="text-xs text-muted-foreground truncate">{ssid || t.tapToCopy}</div>
      {pw && <div className="text-[11px] mt-1 text-primary flex items-center gap-1"><Copy className="h-3 w-3" /> {t.copyPassword}</div>}
    </button>
  )
}

function ActionTile({ icon: Icon, label, sublabel, onClick, weather, property, t, accent = false }) {
  const [w, setW] = useState(null)
  useEffect(() => {
    if (!weather || !property?.location?.lat || !property?.location?.lng) return
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${property.location.lat}&longitude=${property.location.lng}&current=temperature_2m,weather_code&timezone=auto`)
      .then(r => r.json()).then(setW).catch(() => {})
  }, [weather, property?.location?.lat])
  let content = sublabel
  if (weather && w?.current) {
    content = `${Math.round(w.current.temperature_2m)}°  •  ${weatherText(w.current.weather_code, t)}`
  }
  return (
    <button
      onClick={onClick}
      className={
        accent
          ? "rounded-2xl p-4 bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-900 text-left active:scale-[0.98] transition shadow-md relative overflow-hidden"
          : "rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm"
      }
    >
      {accent && (
        <span className="absolute -top-3 -right-3 h-12 w-12 rounded-full bg-white/10 blur-xl" />
      )}
      <Icon className={accent ? "h-5 w-5 mb-2" : "h-5 w-5 mb-2 text-primary"} />
      <div className="text-sm font-semibold">{label}</div>
      <div className={accent ? "text-xs opacity-80 truncate" : "text-xs text-muted-foreground truncate"}>{content}</div>
    </button>
  )
}

function weatherText(code, t) {
  if (code == null) return ''
  if ([0].includes(code)) return t.sunny
  if ([1, 2, 3].includes(code)) return t.partlyCloudy
  if ([45, 48].includes(code)) return t.foggy
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return t.rainy
  if ([71, 73, 75, 77, 85, 86].includes(code)) return t.snow
  if ([95, 96, 99].includes(code)) return t.thunder
  return t.mild
}

function openMap(property) {
  const { lat, lng, address, city } = property.location || {}
  let q
  if (lat && lng) q = `${lat},${lng}`
  else q = encodeURIComponent([address, city].filter(Boolean).join(', '))
  window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank')
}

function callHost(property, t) {
  const c = (property.emergencyContacts || [])[0]
  if (c?.phone) window.location.href = `tel:${c.phone}`
  else toast.info(t.noContact)
}

function openSection(name) {
  window.location.hash = name
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function SectionsModal({ property, t, lang = 'en' }) {
  const [hash, setHash] = useState('')
  useEffect(() => {
    const handler = () => setHash(window.location.hash.replace('#', ''))
    window.addEventListener('hashchange', handler)
    handler()
    return () => window.removeEventListener('hashchange', handler)
  }, [])
  const open = !!hash
  const close = () => { history.replaceState(null, '', window.location.pathname); setHash('') }

  let title = '', body = null
  if (hash === 'check-in') { title = t.checkin; body = <Pre>{property.checkIn || ''}</Pre> }
  else if (hash === 'house-book') {
    title = t.houseBook
    body = (
      <div className="space-y-5">
        {property.houseRules && <Section h={t.rules}><Pre>{property.houseRules}</Pre></Section>}
        {property.checkOut && <Section h={t.checkout}><Pre>{property.checkOut}</Pre></Section>}
      </div>
    )
  }
  else if (hash === 'house-info') {
    title = t.houseInfo || 'House info'
    body = (
      <div className="space-y-5">
        {(property.houseKnowledge || []).length > 0 && (
          <KnowledgeList items={property.houseKnowledge} lang={lang} />
        )}
        {property.parking && <Section h={t.parking}><Pre>{property.parking}</Pre></Section>}
        {(property.appliances || []).length > 0 && (
          <Section h={t.appliances}>
            <Accordion type="single" collapsible>
              {property.appliances.map((a, i) => (
                <AccordionItem key={i} value={`a${i}`}>
                  <AccordionTrigger className="text-sm">{a.title}</AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground"><Pre>{a.instructions}</Pre></AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Section>
        )}
      </div>
    )
  }
  else if (hash === 'emergency') {
    title = t.emergency
    body = (
      <div className="space-y-2">
        {(property.emergencyContacts || []).length === 0 && <div className="text-sm text-muted-foreground">{t.noEmergency}</div>}
        {(property.emergencyContacts || []).map((c, i) => (
          <a key={i} href={`tel:${c.phone}`} className="flex items-center justify-between p-4 rounded-2xl border bg-card active:scale-[0.99] transition">
            <div>
              <div className="font-medium">{c.name}</div>
              <div className="text-sm text-muted-foreground">{c.phone}</div>
            </div>
            <Phone className="h-4 w-4" />
          </a>
        ))}
      </div>
    )
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && close()}>
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto pb-12">
        <SheetHeader className="text-left"><SheetTitle>{title}</SheetTitle></SheetHeader>
        <div className="mt-4 pb-8">{body}</div>
      </SheetContent>
    </Sheet>
  )
}

function Section({ h, children }) {
  return <div><h4 className="font-semibold mb-2">{h}</h4>{children}</div>
}
function Pre({ children }) {
  return <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{children}</p>
}

const KNOWLEDGE_CAT_LABELS = {
  en: { bedding: 'Bedding', outdoor: 'Outdoor', heating: 'Heating', ac: 'Air conditioning', grill: 'Grill', pool: 'Pool', sauna: 'Sauna', trash: 'Trash & recycling', laundry: 'Laundry', appliances: 'Appliances', wifi: 'WiFi & tech', safety: 'Safety', other: 'Other' },
  hr: { bedding: 'Posteljina', outdoor: 'Vani', heating: 'Grijanje', ac: 'Klima uređaj', grill: 'Roštilj', pool: 'Bazen', sauna: 'Sauna', trash: 'Smeće i reciklaža', laundry: 'Pranje rublja', appliances: 'Aparati', wifi: 'WiFi i tehnologija', safety: 'Sigurnost', other: 'Ostalo' },
  de: { bedding: 'Bettwäsche', outdoor: 'Außenbereich', heating: 'Heizung', ac: 'Klimaanlage', grill: 'Grill', pool: 'Pool', sauna: 'Sauna', trash: 'Müll & Recycling', laundry: 'Wäscherei', appliances: 'Geräte', wifi: 'WLAN & Technik', safety: 'Sicherheit', other: 'Sonstiges' },
  it: { bedding: 'Biancheria', outdoor: 'Esterno', heating: 'Riscaldamento', ac: 'Aria condizionata', grill: 'Grill', pool: 'Piscina', sauna: 'Sauna', trash: 'Rifiuti e riciclo', laundry: 'Lavanderia', appliances: 'Elettrodomestici', wifi: 'WiFi e tecnologia', safety: 'Sicurezza', other: 'Altro' },
  fr: { bedding: 'Literie', outdoor: 'Extérieur', heating: 'Chauffage', ac: 'Climatisation', grill: 'Barbecue', pool: 'Piscine', sauna: 'Sauna', trash: 'Déchets & recyclage', laundry: 'Buanderie', appliances: 'Appareils', wifi: 'WiFi & tech', safety: 'Sécurité', other: 'Autre' },
  es: { bedding: 'Ropa de cama', outdoor: 'Exterior', heating: 'Calefacción', ac: 'Aire acondicionado', grill: 'Parrilla', pool: 'Piscina', sauna: 'Sauna', trash: 'Basura y reciclaje', laundry: 'Lavandería', appliances: 'Electrodomésticos', wifi: 'WiFi y tecnología', safety: 'Seguridad', other: 'Otros' },
}

function KnowledgeList({ items, lang = 'en' }) {
  const labels = KNOWLEDGE_CAT_LABELS[lang] || KNOWLEDGE_CAT_LABELS.en
  // Group items by category, preserving the host's ordering inside each group.
  const groups = {}
  for (const it of items) {
    const cat = it.category || 'other'
    if (!groups[cat]) groups[cat] = []
    groups[cat].push(it)
  }
  const order = Object.keys(groups)
  return (
    <div className="space-y-4">
      {order.map(cat => (
        <div key={cat}>
          <div className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-2">
            {labels[cat] || cat}
          </div>
          <Accordion type="single" collapsible className="space-y-1.5">
            {groups[cat].map((k, i) => (
              <AccordionItem key={k.id || `${cat}-${i}`} value={`${cat}-${i}`} className="rounded-2xl border bg-card px-4 data-[state=open]:shadow-sm">
                <AccordionTrigger className="text-sm py-3 font-medium hover:no-underline">
                  {k.title || '—'}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground pb-3">
                  <p className="whitespace-pre-wrap leading-relaxed">{k.content}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      ))}
    </div>
  )
}

function Guide({ property, onBack, onCategory, onAsk, t, lang }) {
  const recs = property.recommendations || {}
  const cats = Object.keys(REC_META).filter(k => (recs[k] || []).length > 0)
  const labels = REC_LABELS[lang] || REC_LABELS.en
  return (
    <motion.div initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} className="px-5 pt-5">
      <button onClick={onBack} className="flex items-center text-sm text-muted-foreground mb-4"><ArrowLeft className="h-4 w-4 mr-1" />{t.back}</button>
      <h2 className="text-2xl font-semibold tracking-tight">{t.yourStay}</h2>
      <p className="text-sm text-muted-foreground mt-1">{t.handPicked}{property.location?.city ? ` • ${property.location.city}` : ''}.</p>

      <div className="grid grid-cols-2 gap-3 mt-5">
        {cats.length === 0 && <div className="col-span-2 text-sm text-muted-foreground bg-muted/50 rounded-2xl p-5">{t.nothingHere}</div>}
        {cats.map(k => {
          const Icon = REC_META[k].icon
          return (
            <button key={k} onClick={() => onCategory(k)} className="rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm">
              <Icon className="h-5 w-5 mb-2 text-primary" />
              <div className="font-semibold text-sm">{labels[k]}</div>
              <div className="text-xs text-muted-foreground">{recs[k].length} {recs[k].length === 1 ? t.pick : t.picks}</div>
            </button>
          )
        })}
      </div>

      <button onClick={onAsk} className="mt-5 w-full rounded-2xl p-4 bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-900 text-left shadow-lg active:scale-[0.99]">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs flex items-center gap-1 opacity-80"><Sparkles className="h-3 w-3" />{t.askTheAi}</div>
            <div className="font-semibold mt-0.5">{t.whatToday}</div>
          </div>
          <ChevronRight className="h-5 w-5" />
        </div>
      </button>
    </motion.div>
  )
}

function CategoryView({ property, catKey, onBack, t, lang }) {
  const Icon = REC_META[catKey].icon
  const labels = REC_LABELS[lang] || REC_LABELS.en
  const items = property.recommendations?.[catKey] || []
  return (
    <motion.div initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} className="px-5 pt-5">
      <button onClick={onBack} className="flex items-center text-sm text-muted-foreground mb-4"><ArrowLeft className="h-4 w-4 mr-1" />{t.back}</button>
      <h2 className="text-2xl font-semibold tracking-tight flex items-center gap-2"><Icon className="h-5 w-5" />{labels[catKey]}</h2>
      <div className="mt-4 space-y-3">
        {items.map((it, i) => {
          const rating = parseFloat(it.rating || 0)
          return (
            <Card key={i} className="rounded-2xl overflow-hidden">
              {it.image && (
                <div className="aspect-[16/9] bg-muted relative">
                  <img src={it.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  {rating > 0 && (
                    <div className="absolute top-3 left-3 flex items-center gap-1 bg-black/55 backdrop-blur text-white text-xs px-2 py-1 rounded-full">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{rating.toFixed(1)}
                    </div>
                  )}
                </div>
              )}
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-semibold">{it.name}</div>
                      {!it.image && rating > 0 && (
                        <div className="flex items-center gap-0.5 text-xs">
                          <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{rating.toFixed(1)}
                        </div>
                      )}
                    </div>
                    {it.description && <div className="text-sm text-muted-foreground mt-1">{it.description}</div>}
                    {it.address && <div className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><MapPin className="h-3 w-3" />{it.address}</div>}
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.name + ' ' + (it.address || ''))}`, '_blank')}>
                    <MapPin className="h-3.5 w-3.5 mr-1.5" />{t.map}
                  </Button>
                  {it.link && <Button size="sm" variant="outline" className="rounded-full" onClick={() => window.open(it.link, '_blank')}>{t.visit}</Button>}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </motion.div>
  )
}

function ConciergeSheet({ open, onClose, property, lang, t }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const sessionId = useMemo(() => getSessionId(), [])
  const scrollRef = useRef(null)

  // Reset greeting whenever language changes
  useEffect(() => {
    if (open) {
      setMessages([{ role: 'assistant', content: t.aiGreeting(property.name) }])
    }
  }, [open, lang])

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollTo({ top: 999999, behavior: 'smooth' }), 50)
  }, [messages, loading])

  const send = async () => {
    if (!input.trim() || loading) return
    const userMsg = input.trim()
    setMessages(m => [...m, { role: 'user', content: userMsg }])
    setInput('')
    setLoading(true)
    try {
      const { answer } = await api(`public/properties/${property.id}/concierge`, {
        method: 'POST',
        body: { sessionId, message: userMsg, lang },
      })
      setMessages(m => [...m, { role: 'assistant', content: answer }])
    } catch (e) {
      setMessages(m => [...m, { role: 'assistant', content: t.aiOffline }])
    } finally { setLoading(false) }
  }

  const suggestions = [t.suggestionRestaurants, t.suggestionToday, t.suggestionBeaches, t.suggestionWifi, t.suggestionFamily, t.suggestionGems]

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl h-[88vh] flex flex-col p-0">
        <SheetHeader className="px-5 pt-5 pb-3 text-left border-b">
          <SheetTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4" />{t.aiConcierge}</SheetTitle>
        </SheetHeader>
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl px-4 py-2.5 text-sm">
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: '240ms' }} />
                </span>
              </div>
            </div>
          )}
        </div>
        {messages.length <= 1 && (
          <div className="px-5 pb-2 flex flex-wrap gap-2">
            {suggestions.map(s => (
              <button key={s} onClick={() => { setInput(s); setTimeout(send, 50) }} className="text-xs px-3 py-1.5 rounded-full bg-muted hover:bg-accent transition">{s}</button>
            ))}
          </div>
        )}
        <div className="border-t p-3 flex gap-2 bg-background pb-[max(env(safe-area-inset-bottom),12px)]">
          <Input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder={t.askPlaceholder} disabled={loading} />
          <Button onClick={send} disabled={loading || !input.trim()} size="icon"><Send className="h-4 w-4" /></Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export default GuestPage
