'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Wifi, Copy, MapPin, Sparkles, Phone, BookOpen, Sun, Cloud, CloudRain, CloudSnow,
  ChefHat, Waves, Martini, Camera, Bike, ShoppingBag, Music, Gem, Send, X,
  KeyRound, LogOut as Out, Compass, ChevronRight, Globe2, MessageCircle, ArrowLeft,
  AlertTriangle, Languages, Star,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from 'sonner'
import api from '@/lib/api'

const REC_META = {
  restaurants: { label: 'Restaurants', icon: ChefHat },
  beaches: { label: 'Beaches', icon: Waves },
  bars: { label: 'Bars', icon: Martini },
  attractions: { label: 'Attractions', icon: Camera },
  activities: { label: 'Activities', icon: Bike },
  shops: { label: 'Shops', icon: ShoppingBag },
  nightlife: { label: 'Nightlife', icon: Music },
  hiddenGems: { label: 'Hidden Gems', icon: Gem },
}

function getSessionId() {
  if (typeof window === 'undefined') return 'srv'
  let s = sessionStorage.getItem('sp-session')
  if (!s) { s = crypto.randomUUID(); sessionStorage.setItem('sp-session', s) }
  return s
}

function GuestPage() {
  const { id } = useParams()
  const [property, setProperty] = useState(null)
  const [error, setError] = useState(null)
  const [view, setView] = useState('home') // 'home' | 'guide' | 'cat'
  const [activeCat, setActiveCat] = useState(null)
  const [chatOpen, setChatOpen] = useState(false)

  useEffect(() => {
    api(`public/properties/${id}`)
      .then(({ property }) => setProperty(property))
      .catch(e => setError(e.message))
  }, [id])

  // Track scan/visit once
  useEffect(() => {
    if (!property) return
    api(`public/properties/${id}/event`, { method: 'POST', body: { type: 'scan' } }).catch(() => {})
  }, [property?.id])

  if (error) return <Centered>This property link is invalid.</Centered>
  if (!property) return <Centered><div className="animate-pulse text-muted-foreground">Loading your stay…</div></Centered>

  const photo = property.photos?.[0]
  const heroPhoto = photo || 'https://images.pexels.com/photos/31817160/pexels-photo-31817160.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=1200'

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-md mx-auto pb-32 relative">
        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Hero property={property} photo={heroPhoto} />

              <div className="px-5 -mt-12 relative z-10">
                <Card className="rounded-3xl overflow-hidden shadow-xl">
                  <CardContent className="p-5">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">Welcome to</div>
                    <h1 className="text-2xl font-semibold leading-tight mt-1">{property.name}</h1>
                    {property.location?.city && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="h-3.5 w-3.5" /> {[property.location.city, property.location.country].filter(Boolean).join(', ')}
                      </p>
                    )}
                    {property.description && <p className="text-sm mt-3 text-muted-foreground line-clamp-3">{property.description}</p>}
                  </CardContent>
                </Card>
              </div>

              <div className="px-5 mt-6 grid grid-cols-2 gap-3">
                <WifiTile property={property} />
                <ActionTile icon={KeyRound} label="Check-in" sublabel="How to enter" onClick={() => openSection('check-in')} />
                <ActionTile icon={BookOpen} label="House book" sublabel="Rules, parking, more" onClick={() => openSection('house-book')} />
                <ActionTile icon={Compass} label="Local guide" sublabel="Host's picks" onClick={() => setView('guide')} />
                <ActionTile icon={Sun} label="Weather" sublabel="Today's forecast" weather property={property} />
                <ActionTile icon={MapPin} label="Map" sublabel="Open in Maps" onClick={() => openMap(property)} />
                <ActionTile icon={Phone} label="Contact host" sublabel="Tap to call" onClick={() => callHost(property)} />
                <ActionTile icon={AlertTriangle} label="Emergency" sublabel="Important numbers" onClick={() => openSection('emergency')} />
              </div>

              <div className="px-5 mt-6">
                <button onClick={() => setChatOpen(true)} className="w-full rounded-3xl p-5 bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-900 text-left shadow-xl active:scale-[0.99] transition">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs opacity-80"><Sparkles className="h-3.5 w-3.5" />AI concierge</div>
                      <div className="text-lg font-semibold mt-1">Ask me anything about your stay</div>
                      <div className="text-xs opacity-80 mt-1">Restaurants, parking, the coffee machine…</div>
                    </div>
                    <ChevronRight className="h-5 w-5" />
                  </div>
                </button>
              </div>

              {(property.faq || []).length > 0 && (
                <div className="px-5 mt-6">
                  <h3 className="font-semibold mb-2">FAQ</h3>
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
                Powered by StayPilot
              </div>
            </motion.div>
          )}

          {view === 'guide' && (
            <Guide property={property} onBack={() => setView('home')} onCategory={(k) => { setActiveCat(k); setView('cat') }} onAsk={() => setChatOpen(true)} />
          )}

          {view === 'cat' && (
            <CategoryView property={property} catKey={activeCat} onBack={() => setView('guide')} />
          )}
        </AnimatePresence>

        <SectionsModal property={property} />
      </div>

      <ConciergeSheet open={chatOpen} onClose={() => setChatOpen(false)} property={property} />
    </div>
  )
}

function Centered({ children }) {
  return <div className="min-h-screen flex items-center justify-center p-6 text-center">{children}</div>
}

function Hero({ property, photo }) {
  const photos = property.photos?.length ? property.photos : [photo]
  const [idx, setIdx] = useState(0)
  useEffect(() => {
    if (photos.length < 2) return
    const t = setInterval(() => setIdx(i => (i + 1) % photos.length), 4500)
    return () => clearInterval(t)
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
        {photos.length > 1 && (
          <div className="flex gap-1">
            {photos.map((_, i) => (
              <div key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/50'}`} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function WifiTile({ property }) {
  const ssid = property.wifi?.ssid
  const pw = property.wifi?.password
  const copy = () => {
    if (!pw) return toast.info('Host hasn\'t added a WiFi password yet')
    navigator.clipboard.writeText(pw)
    toast.success('Password copied')
    api(`public/properties/${property.id}/event`, { method: 'POST', body: { type: 'wifi_copy' } }).catch(() => {})
  }
  return (
    <button onClick={copy} className="rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm">
      <Wifi className="h-5 w-5 mb-2 text-primary" />
      <div className="text-sm font-semibold">WiFi</div>
      <div className="text-xs text-muted-foreground truncate">{ssid || 'Tap to copy password'}</div>
      {pw && <div className="text-[11px] mt-1 text-primary flex items-center gap-1"><Copy className="h-3 w-3" /> Copy password</div>}
    </button>
  )
}

function ActionTile({ icon: Icon, label, sublabel, onClick, weather, property }) {
  const [w, setW] = useState(null)
  useEffect(() => {
    if (!weather || !property?.location?.lat || !property?.location?.lng) return
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${property.location.lat}&longitude=${property.location.lng}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto`)
      .then(r => r.json()).then(setW).catch(() => {})
  }, [weather, property?.location?.lat])
  let content = sublabel
  if (weather && w?.current) {
    content = `${Math.round(w.current.temperature_2m)}°  •  ${weatherText(w.current.weather_code)}`
  }
  return (
    <button onClick={onClick} className="rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm">
      <Icon className="h-5 w-5 mb-2 text-primary" />
      <div className="text-sm font-semibold">{label}</div>
      <div className="text-xs text-muted-foreground truncate">{content}</div>
    </button>
  )
}

function weatherText(code) {
  if (code == null) return ''
  if ([0].includes(code)) return 'Sunny'
  if ([1,2,3].includes(code)) return 'Partly cloudy'
  if ([45,48].includes(code)) return 'Foggy'
  if ([51,53,55,61,63,65,80,81,82].includes(code)) return 'Rainy'
  if ([71,73,75,77,85,86].includes(code)) return 'Snow'
  if ([95,96,99].includes(code)) return 'Thunder'
  return 'Mild'
}

function openMap(property) {
  const { lat, lng, address, city } = property.location || {}
  let q
  if (lat && lng) q = `${lat},${lng}`
  else q = encodeURIComponent([address, city].filter(Boolean).join(', '))
  window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank')
}

function callHost(property) {
  const c = (property.emergencyContacts || [])[0]
  if (c?.phone) window.location.href = `tel:${c.phone}`
  else toast.info('Host hasn\'t added a contact number yet.')
}

/* Sections modal — uses URL hash for simplicity */
function openSection(name) {
  window.location.hash = name
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function SectionsModal({ property }) {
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
  if (hash === 'check-in') { title = 'Check-in'; body = <Pre>{property.checkIn || 'Your host will share details before arrival.'}</Pre> }
  else if (hash === 'house-book') {
    title = 'House book'
    body = (
      <div className="space-y-5">
        {property.houseRules && <Section h="House rules"><Pre>{property.houseRules}</Pre></Section>}
        {property.parking && <Section h="Parking"><Pre>{property.parking}</Pre></Section>}
        {property.checkOut && <Section h="Check-out"><Pre>{property.checkOut}</Pre></Section>}
        {(property.appliances || []).length > 0 && (
          <Section h="Appliances">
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
    title = 'Emergency contacts'
    body = (
      <div className="space-y-2">
        {(property.emergencyContacts || []).length === 0 && <div className="text-sm text-muted-foreground">No emergency contacts added.</div>}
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
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[85vh] overflow-y-auto">
        <SheetHeader className="text-left"><SheetTitle>{title}</SheetTitle></SheetHeader>
        <div className="mt-4">{body}</div>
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

/* ---------------- Local Guide ---------------- */
function Guide({ property, onBack, onCategory, onAsk }) {
  const recs = property.recommendations || {}
  const cats = Object.keys(REC_META).filter(k => (recs[k] || []).length > 0)
  return (
    <motion.div initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} className="px-5 pt-5">
      <button onClick={onBack} className="flex items-center text-sm text-muted-foreground mb-4"><ArrowLeft className="h-4 w-4 mr-1" />Back</button>
      <h2 className="text-2xl font-semibold tracking-tight">Local guide</h2>
      <p className="text-sm text-muted-foreground mt-1">Hand-picked by your host{property.location?.city ? ` in ${property.location.city}` : ''}.</p>

      <div className="grid grid-cols-2 gap-3 mt-5">
        {cats.length === 0 && <div className="col-span-2 text-sm text-muted-foreground bg-muted/50 rounded-2xl p-5">Your host is still curating recommendations. Try the AI concierge for ideas.</div>}
        {cats.map(k => {
          const Icon = REC_META[k].icon
          return (
            <button key={k} onClick={() => onCategory(k)} className="rounded-2xl p-4 bg-card border text-left active:scale-[0.98] transition shadow-sm">
              <Icon className="h-5 w-5 mb-2 text-primary" />
              <div className="font-semibold text-sm">{REC_META[k].label}</div>
              <div className="text-xs text-muted-foreground">{recs[k].length} {recs[k].length === 1 ? 'pick' : 'picks'}</div>
            </button>
          )
        })}
      </div>

      <button onClick={onAsk} className="mt-5 w-full rounded-2xl p-4 bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-900 text-left shadow-lg active:scale-[0.99]">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs flex items-center gap-1 opacity-80"><Sparkles className="h-3 w-3" />Ask the AI</div>
            <div className="font-semibold mt-0.5">"What should I do today?"</div>
          </div>
          <ChevronRight className="h-5 w-5" />
        </div>
      </button>
    </motion.div>
  )
}

function CategoryView({ property, catKey, onBack }) {
  const meta = REC_META[catKey]
  const items = property.recommendations?.[catKey] || []
  return (
    <motion.div initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} className="px-5 pt-5">
      <button onClick={onBack} className="flex items-center text-sm text-muted-foreground mb-4"><ArrowLeft className="h-4 w-4 mr-1" />Back</button>
      <h2 className="text-2xl font-semibold tracking-tight flex items-center gap-2"><meta.icon className="h-5 w-5" />{meta.label}</h2>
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
                    <MapPin className="h-3.5 w-3.5 mr-1.5" />Map
                  </Button>
                  {it.link && <Button size="sm" variant="outline" className="rounded-full" onClick={() => window.open(it.link, '_blank')}>Visit</Button>}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </motion.div>
  )
}

/* ---------------- AI Concierge Chat ---------------- */
function ConciergeSheet({ open, onClose, property }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const sessionId = useMemo(() => getSessionId(), [])
  const scrollRef = useRef(null)

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{ role: 'assistant', content: `Hi! I'm your AI concierge for ${property.name}. Ask me anything — best restaurants tonight, how the coffee machine works, what to do with kids, parking, anything.` }])
    }
  }, [open])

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
      const { answer } = await api(`public/properties/${property.id}/concierge`, { method: 'POST', body: { sessionId, message: userMsg } })
      setMessages(m => [...m, { role: 'assistant', content: answer }])
    } catch (e) {
      setMessages(m => [...m, { role: 'assistant', content: '⚠️ Sorry, I had trouble answering. Try again in a moment.' }])
    } finally { setLoading(false) }
  }

  const suggestions = ['Best restaurants tonight', 'What to do today?', 'Beaches nearby', 'How does the WiFi work?', 'Family activities', 'Hidden gems']

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl h-[88vh] flex flex-col p-0">
        <SheetHeader className="px-5 pt-5 pb-3 text-left border-b">
          <SheetTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4" />AI Concierge</SheetTitle>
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
          <Input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Ask anything…" disabled={loading} />
          <Button onClick={send} disabled={loading || !input.trim()} size="icon"><Send className="h-4 w-4" /></Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export default GuestPage
