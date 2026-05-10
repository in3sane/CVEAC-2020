'use client'

import { useEffect, useMemo, useRef, useState, useCallback, createContext, useContext } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import QRCode from 'react-qr-code'
import {
  Compass, Wifi, KeyRound, Sparkles, MapPin, QrCode, Plus, LogOut, Moon, Sun,
  Image as ImageIcon, Trash2, ExternalLink, Copy, Edit3, ChevronRight, ArrowRight,
  Languages, BarChart3, Building2, Star, ShieldCheck, Eye, Settings, X, Wand2,
  ChefHat, Waves, Martini, Camera, Bike, ShoppingBag, Music, Gem, MessageCircle,
  Send, Smartphone, ArrowLeft, Loader2, Search, Home, BookOpen, Phone, RefreshCw,
  Globe2, Zap, Check, Lock, Crown,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import api from '@/lib/api'
import ImageUpload from '@/components/ImageUpload'
import { getLimits } from '@/lib/plans'
import PlanBadge from '@/components/PlanBadge'
import UpgradeModal from '@/components/UpgradeModal'
import BetaRequestModal from '@/components/BetaRequestModal'
import FeedbackModal from '@/components/FeedbackModal'
import WelcomeModal from '@/components/WelcomeModal'

/* ---------------- Plan context ---------------- */
const PlanCtx = createContext({
  user: null,
  plan: 'FREE',
  limits: getLimits('FREE'),
  isAdmin: false,
  openUpgrade: () => {},
  handleApiError: () => {},
})

export const usePlan = () => useContext(PlanCtx)

/* ---------------- Helpers: guest URL + robust clipboard ---------------- */
function getGuestUrl(propertyId) {
  if (!propertyId) return ''
  const base = process.env.NEXT_PUBLIC_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  return `${(base || '').replace(/\/$/, '')}/g/${propertyId}`
}

async function copyToClipboard(text) {
  if (!text) return false
  // Modern API — only works on secure contexts (https) and not always inside iframes
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {
    // fall through to fallback
  }
  // Fallback: temporary textarea + execCommand('copy')
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '0'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch (e) {
    return false
  }
}

const HERO_IMAGES = [
  'https://images.pexels.com/photos/31817160/pexels-photo-31817160.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.unsplash.com/photo-1613977257365-aaae5a9817ff?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1ODR8MHwxfHNlYXJjaHwzfHxsdXh1cnklMjB2aWxsYXxlbnwwfHx8fDE3NzgxNDcxMDN8MA&ixlib=rb-4.1.0&q=85',
  'https://images.pexels.com/photos/29453302/pexels-photo-29453302.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.unsplash.com/photo-1721369483526-62f48a00b949?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1MDV8MHwxfHNlYXJjaHw0fHxiZWFjaCUyMGhvdXNlfGVufDB8fHx8MTc3ODE0NzEwM3ww&ixlib=rb-4.1.0&q=85',
]

const REC_CATEGORIES = [
  { key: 'restaurants', label: 'Restaurants', icon: ChefHat, hint: 'Where locals eat' },
  { key: 'beaches', label: 'Beaches', icon: Waves, hint: 'Sand & sea' },
  { key: 'bars', label: 'Bars', icon: Martini, hint: 'Drinks & vibes' },
  { key: 'attractions', label: 'Attractions', icon: Camera, hint: 'Must-see places' },
  { key: 'activities', label: 'Activities', icon: Bike, hint: 'Things to do' },
  { key: 'shops', label: 'Shops', icon: ShoppingBag, hint: 'Boutiques & markets' },
  { key: 'nightlife', label: 'Nightlife', icon: Music, hint: 'After dark' },
  { key: 'hiddenGems', label: 'Hidden Gems', icon: Gem, hint: 'Local secrets' },
]

const AI_SUGGESTIBLE = ['restaurants', 'attractions', 'activities', 'hiddenGems', 'beaches', 'bars', 'nightlife']

function useAuth() {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = typeof window !== 'undefined' ? localStorage.getItem('sp-token') : null
    if (!t) { setLoading(false); return }
    api('auth/me', { token: t })
      .then(({ user }) => { setUser(user); setToken(t) })
      .catch(() => { localStorage.removeItem('sp-token') })
      .finally(() => setLoading(false))
  }, [])

  const login = (t, u) => { localStorage.setItem('sp-token', t); setToken(t); setUser(u) }
  const logout = () => { localStorage.removeItem('sp-token'); setToken(null); setUser(null) }
  return { user, token, loading, login, logout }
}

function ThemeToggle({ size = 'icon' }) {
  const [dark, setDark] = useState(false)
  useEffect(() => { setDark(document.documentElement.classList.contains('dark')) }, [])
  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('sp-theme', next ? 'dark' : 'light')
  }
  return (
    <Button variant="ghost" size={size} onClick={toggle} aria-label="toggle theme" className="rounded-full">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  )
}

function Logo({ size = 'md' }) {
  const text = size === 'lg' ? 'text-2xl' : 'text-lg'
  const box = size === 'lg' ? 'h-10 w-10' : 'h-8 w-8'
  return (
    <div className="flex items-center gap-2.5">
      <div className={`${box} rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-white dark:to-zinc-300 flex items-center justify-center shadow-lg`}>
        <Compass className={`${size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} text-white dark:text-zinc-900`} />
      </div>
      <span className={`font-display font-semibold tracking-tight ${text}`}>StayPilot</span>
    </div>
  )
}

/* ---------------- Landing ---------------- */
const DEMO_PROPERTY_ID = 'bfb8e3aa-aaa5-4a23-bd5b-417fd9deed0d'
const BETA_MODE = true
const INVITE_ONLY_BETA = true

function getDemoUrl() {
  if (typeof window === 'undefined') return ''
  const base = process.env.NEXT_PUBLIC_BASE_URL || window.location.origin
  return `${base.replace(/\/$/, '')}/g/${DEMO_PROPERTY_ID}`
}

function Landing({ onAuth, openBeta }) {
  // Force dark mode on landing for premium feel; restore on unmount
  useEffect(() => {
    const wasDark = document.documentElement.classList.contains('dark')
    document.documentElement.classList.add('dark')
    return () => { if (!wasDark) document.documentElement.classList.remove('dark') }
  }, [])

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 relative overflow-x-hidden">
      {/* Ambient gradient blobs */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full bg-amber-500/15 blur-[120px]" />
        <div className="absolute top-1/3 -right-40 h-[400px] w-[400px] rounded-full bg-violet-500/15 blur-[120px]" />
        <div className="absolute bottom-0 left-1/3 h-[400px] w-[400px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      <LandingNav onAuth={onAuth} scrollTo={scrollTo} openBeta={openBeta} />
      <Hero onAuth={onAuth} scrollTo={scrollTo} openBeta={openBeta} />
      <Features />
      <HowItWorks />
      <LiveDemo />
      <Pricing onAuth={onAuth} openBeta={openBeta} />
      {!BETA_MODE && <FoundingHosts onAuth={onAuth} openBeta={openBeta} />}
      <Testimonials />
      <FAQ />
      <CTAFooter onAuth={onAuth} openBeta={openBeta} />
      <LandingFooter />
    </div>
  )
}

function LandingNav({ onAuth, scrollTo, openBeta }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const link = 'text-sm text-zinc-400 hover:text-white transition'
  return (
    <header className={`sticky top-0 z-40 transition-all ${scrolled ? 'backdrop-blur-xl bg-zinc-950/80 border-b border-white/5' : ''}`}>
      <div className="container flex items-center justify-between py-4">
        <Logo />
        <nav className="hidden md:flex items-center gap-7">
          <button onClick={() => scrollTo('features')} className={link}>Features</button>
          <button onClick={() => scrollTo('how')} className={link}>How it works</button>
          <button onClick={() => scrollTo('demo')} className={link}>Demo</button>
          <button onClick={() => scrollTo('pricing')} className={link}>Pricing</button>
          <button onClick={() => scrollTo('faq')} className={link}>FAQ</button>
        </nav>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => onAuth('login')} className="text-zinc-300 hover:text-white hover:bg-white/5 rounded-full">Sign in</Button>
          {INVITE_ONLY_BETA ? (
            <Button
              size="sm"
              onClick={() => openBeta?.('PRO', 'nav')}
              className="rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />Request Access
            </Button>
          ) : (
            <Button size="sm" onClick={() => onAuth('register')} className="rounded-full bg-white text-zinc-900 hover:bg-zinc-200">Get started</Button>
          )}
        </div>
      </div>
    </header>
  )
}

function Hero({ onAuth, scrollTo, openBeta }) {
  const [stats, setStats] = useState({ limit: 25, approved: 0, remaining: 25, full: false })
  useEffect(() => {
    if (INVITE_ONLY_BETA || BETA_MODE) {
      api('founding-hosts/stats').then(setStats).catch(() => {})
    }
  }, [])
  return (
    <section className="container pt-12 md:pt-20 pb-24 md:pb-32 relative">
      <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="relative z-10">
          {INVITE_ONLY_BETA ? (
            <div className="flex flex-wrap items-center gap-2 mb-6">
              <Badge variant="outline" className="rounded-full border-amber-300/30 bg-amber-300/10 text-amber-200 px-3 py-1.5 backdrop-blur">
                <Sparkles className="h-3 w-3 mr-1.5" /> Limited beta access available
              </Badge>
              <Badge variant="outline" className="rounded-full border-white/10 bg-white/5 text-zinc-300 px-3 py-1.5 backdrop-blur">
                <Crown className="h-3 w-3 mr-1.5 text-amber-300" />
                FREE PRO access for first {stats.limit} hosts
              </Badge>
            </div>
          ) : (
            <Badge variant="outline" className="rounded-full border-white/15 bg-white/5 text-zinc-300 px-3 py-1.5 mb-6 backdrop-blur">
              <Sparkles className="h-3 w-3 mr-1.5 text-amber-400" /> AI-powered digital concierge
            </Badge>
          )}
          <h1 className="font-display text-5xl md:text-7xl lg:text-[5.5rem] tracking-tight leading-[0.98] font-semibold">
            AI Digital Concierge
            <span className="block bg-gradient-to-r from-amber-300 via-amber-200 to-rose-200 bg-clip-text text-transparent italic mt-2">
              for Vacation Rentals
            </span>
          </h1>
          <p className="mt-7 text-lg md:text-xl text-zinc-400 leading-relaxed max-w-xl">
            Upgrade your guest experience with QR-powered digital guides, local recommendations, multilingual support, and an AI concierge that answers in seconds — 24/7.
          </p>

          {INVITE_ONLY_BETA && (
            <div className="mt-7 max-w-md">
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                <span><strong className="text-zinc-100">{stats.approved}/{stats.limit}</strong> spots taken</span>
                <span className="text-amber-200 font-semibold">
                  {stats.full ? 'Beta full' : `${stats.remaining} left`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.05] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, Math.round((stats.approved / Math.max(1, stats.limit)) * 100))}%` }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-amber-300 to-rose-200"
                />
              </div>
            </div>
          )}

          <div className="mt-10 flex flex-wrap gap-3">
            {INVITE_ONLY_BETA ? (
              <>
                <Button
                  size="lg"
                  onClick={() => openBeta?.('PRO', 'hero')}
                  className="rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0 px-7 h-12"
                >
                  🚀 Get Free Beta Access <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => scrollTo('demo')}
                  className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 px-7 h-12"
                >
                  View Live Demo
                </Button>
              </>
            ) : (
              <>
                <Button size="lg" onClick={() => scrollTo('demo')} className="rounded-full bg-white text-zinc-900 hover:bg-zinc-200 px-7 h-12">
                  Try Demo <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => onAuth('register')} className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 px-7 h-12">
                  Get Early Access
                </Button>
              </>
            )}
          </div>
          <div className="mt-12 flex items-center gap-8 text-sm text-zinc-500">
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-400" />No app to install</div>
            <div className="flex items-center gap-2"><Zap className="h-4 w-4 text-amber-400" />3-min setup</div>
            <div className="flex items-center gap-2"><Globe2 className="h-4 w-4 text-violet-400" />6 languages</div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, delay: 0.15 }} className="relative flex items-center justify-center">
          <div className="absolute inset-0 -m-12 bg-gradient-to-br from-amber-400/20 via-rose-300/10 to-violet-500/20 blur-3xl rounded-full" />
          <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }} className="relative">
            <div className="phone-frame">
              <div className="phone-screen">
                <iframe src={`/g/${DEMO_PROPERTY_ID}`} className="w-full h-full border-0" title="Guest preview" loading="lazy" />
              </div>
            </div>
          </motion.div>
          {/* Floating badges */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1 }}
            className="absolute top-12 -left-2 md:-left-12 glass rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-amber-400/20 flex items-center justify-center"><Wifi className="h-4 w-4 text-amber-300" /></div>
            <div>
              <div className="text-xs text-zinc-400">WiFi auto-copied</div>
              <div className="text-sm font-medium">Villa-Guest</div>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2 }}
            className="absolute bottom-16 -right-2 md:-right-10 glass rounded-2xl px-4 py-3 shadow-2xl max-w-[220px]">
            <div className="flex items-center gap-2 text-xs text-zinc-400 mb-1"><Sparkles className="h-3 w-3 text-amber-400" />AI concierge</div>
            <div className="text-sm">"Best pasta tonight near the villa?"</div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

function SectionLabel({ children }) {
  return <div className="text-xs font-semibold uppercase tracking-widest text-amber-400/80 mb-3">{children}</div>
}

function Features() {
  const features = [
    { icon: QrCode, title: 'QR Guest Guide', desc: 'One QR code per property. Guests scan and instantly get a beautiful mobile experience — no app to install.', color: 'from-amber-400 to-rose-400' },
    { icon: Sparkles, title: 'AI Concierge', desc: 'GPT-powered assistant trained on your property + local recommendations. Replies 24/7 in any language.', color: 'from-violet-400 to-fuchsia-400' },
    { icon: Compass, title: 'Local Recommendations', desc: 'Add hand-picked restaurants, beaches, hidden gems. Or let AI pull verified spots from Google Maps.', color: 'from-emerald-400 to-teal-400' },
    { icon: Languages, title: 'Multilingual Support', desc: 'Guests browse in English, Hrvatski, Deutsch, Italiano, Français, Español. AI replies in their language.', color: 'from-blue-400 to-cyan-400' },
    { icon: Building2, title: 'Host Dashboard', desc: 'Manage every villa, apartment and home from one elegant cockpit. Live mobile preview as you type.', color: 'from-orange-400 to-amber-400' },
    { icon: BarChart3, title: 'Analytics', desc: 'See QR scans, AI questions, WiFi copies. Know what your guests really want — and improve their stay.', color: 'from-pink-400 to-rose-400' },
  ]
  return (
    <section id="features" className="container py-24 md:py-32 scroll-mt-20">
      <div className="max-w-3xl">
        <SectionLabel>Features</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">Everything your guests need.<span className="text-zinc-500"> Nothing they don't.</span></h2>
        <p className="mt-5 text-zinc-400 text-lg max-w-xl">A premium replacement for that dusty paper guidebook on the kitchen counter.</p>
      </div>
      <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {features.map((f, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-50px' }} transition={{ delay: (i % 3) * 0.07, duration: 0.5 }}>
            <div className="group relative rounded-3xl border border-white/10 bg-white/[0.02] p-7 h-full hover:border-white/20 hover:bg-white/[0.04] transition-all">
              <div className={`absolute inset-0 -z-10 rounded-3xl bg-gradient-to-br ${f.color} opacity-0 group-hover:opacity-10 transition-opacity blur-xl`} />
              <div className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center mb-5 shadow-lg`}>
                <f.icon className="h-5 w-5 text-zinc-900" />
              </div>
              <h3 className="font-display text-xl tracking-tight">{f.title}</h3>
              <p className="text-sm text-zinc-400 mt-2 leading-relaxed">{f.desc}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

function HowItWorks() {
  const steps = [
    { n: '01', icon: Building2, title: 'Host creates property', desc: 'Sign up free. Add WiFi, check-in details, photos, recommendations. Live mobile preview as you type.' },
    { n: '02', icon: QrCode, title: 'Generate QR code', desc: 'Each property gets a unique, dynamic QR. Print it once and place it inside. Edit content anytime.' },
    { n: '03', icon: Smartphone, title: 'Guests scan & enjoy', desc: 'No app to install. They open a beautiful PWA, ask the AI concierge, and feel like VIPs.' },
  ]
  return (
    <section id="how" className="container py-24 md:py-32 scroll-mt-20">
      <div className="max-w-3xl">
        <SectionLabel>How it works</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">From paper guide to <span className="bg-gradient-to-r from-amber-300 to-rose-200 bg-clip-text text-transparent">premium concierge</span> in three steps.</h2>
      </div>
      <div className="mt-16 grid md:grid-cols-3 gap-5 relative">
        {/* connector line */}
        <div className="hidden md:block absolute top-12 left-[16%] right-[16%] h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        {steps.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12, duration: 0.6 }}
            className="relative rounded-3xl border border-white/10 bg-white/[0.02] p-8 hover:bg-white/[0.04] transition">
            <div className="flex items-center justify-between mb-5">
              <div className="h-12 w-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center backdrop-blur">
                <s.icon className="h-5 w-5 text-amber-300" />
              </div>
              <div className="font-display text-3xl text-white/15 tracking-tighter">{s.n}</div>
            </div>
            <h3 className="font-display text-2xl tracking-tight">{s.title}</h3>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">{s.desc}</p>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

function LiveDemo() {
  const demoUrl = getDemoUrl()
  return (
    <section id="demo" className="container py-24 md:py-32 scroll-mt-20">
      <div className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-zinc-900 via-zinc-900/40 to-zinc-950 p-8 md:p-16 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="grid lg:grid-cols-2 gap-12 items-center relative">
          <div>
            <SectionLabel>Real guest experience</SectionLabel>
            <h2 className="font-display text-4xl md:text-5xl tracking-tight">
              See exactly what your <br /><span className="text-zinc-500">guests will experience.</span>
            </h2>
            <p className="mt-5 text-zinc-400 leading-relaxed">
              Scan the QR code and instantly test the full guest experience: WiFi, AI concierge, local recommendations, house information and more. <strong className="text-zinc-300">No app install required.</strong>
            </p>
            <div className="mt-8 flex items-center gap-5">
              <div className="bg-white p-4 rounded-2xl shadow-2xl">
                {typeof window !== 'undefined' && <QRCode value={demoUrl} size={140} />}
              </div>
              <div className="space-y-3">
                <Button size="lg" onClick={() => window.open(demoUrl, '_blank')} className="rounded-full bg-white text-zinc-900 hover:bg-zinc-200 w-full">
                  <ExternalLink className="h-4 w-4 mr-2" />Open demo
                </Button>
                <Button size="lg" variant="outline" onClick={() => { copyToClipboard(demoUrl).then(ok => ok ? toast.success('Demo link copied') : toast.error('Could not copy — please copy manually')) }} className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 w-full">
                  <Copy className="h-4 w-4 mr-2" />Copy link
                </Button>
              </div>
            </div>
          </div>
          <div className="relative flex justify-center">
            <div className="absolute inset-0 -m-8 bg-gradient-to-br from-amber-400/20 to-violet-500/20 blur-3xl rounded-full" />
            <div className="phone-frame relative">
              <div className="phone-screen">
                <iframe src={`/g/${DEMO_PROPERTY_ID}`} className="w-full h-full border-0" title="Live demo" loading="lazy" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Pricing({ onAuth, openBeta }) {
  if (BETA_MODE) return <BetaPricing openBeta={openBeta} />
  return <LegacyPricing onAuth={onAuth} openBeta={openBeta} />
}

/* ---------------- Beta-mode pricing (active during beta validation) ---------------- */
function BetaPricing({ openBeta }) {
  const [stats, setStats] = useState({ limit: 25, approved: 0, remaining: 25, full: false })
  useEffect(() => {
    api('founding-hosts/stats').then(setStats).catch(() => {})
  }, [])
  const pct = Math.min(100, Math.round((stats.approved / Math.max(1, stats.limit)) * 100))
  const benefits = [
    'PRO features unlocked',
    'AI Concierge',
    'Multiple properties',
    'Analytics',
    'Local recommendations',
    'Direct founder support',
    'Priority feature requests',
  ]
  return (
    <section id="pricing" className="container py-24 md:py-32 scroll-mt-20">
      <div className="text-center max-w-2xl mx-auto">
        <SectionLabel>Founding Hosts Beta</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">
          <span className="bg-gradient-to-r from-amber-200 via-rose-200 to-amber-200 bg-clip-text text-transparent">Founding Hosts Beta</span>
        </h2>
        <p className="mt-5 text-zinc-300 text-lg">
          Get FREE PRO access during beta. Help shape the future of guest experience.
        </p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 text-amber-200 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase">
          <Sparkles className="h-3 w-3" />
          Limited beta access available
        </div>
      </div>

      <div className="mt-14 max-w-2xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="relative rounded-[2rem] overflow-hidden border border-amber-300/30 bg-gradient-to-b from-amber-300/[0.07] via-zinc-950 to-zinc-950 shadow-2xl shadow-amber-500/10"
        >
          {/* Decorative blobs */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -top-20 -left-10 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
            <div className="absolute -bottom-20 -right-10 h-72 w-72 rounded-full bg-rose-400/10 blur-3xl" />
          </div>

          {/* Top ribbon */}
          <div className="relative bg-gradient-to-r from-amber-300 to-rose-200 text-zinc-900 text-[11px] font-semibold tracking-wider uppercase text-center py-2 flex items-center justify-center gap-2">
            <Crown className="h-3.5 w-3.5" />
            For first {stats.limit} hosts
          </div>

          <div className="relative p-8 md:p-12">
            {/* Hero price */}
            <div className="text-center">
              <div className="font-display text-6xl md:text-7xl tracking-tight bg-gradient-to-r from-amber-200 via-rose-200 to-amber-200 bg-clip-text text-transparent">
                FREE
              </div>
              <div className="mt-2 text-zinc-400 text-sm tracking-wider uppercase">
                During Beta · No credit card
              </div>
            </div>

            {/* Live counter */}
            <div className="mt-8 max-w-md mx-auto">
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
                <span>
                  <strong className="text-zinc-100">{stats.approved}/{stats.limit}</strong> Founding Host spots taken
                </span>
                <span className="text-amber-200 font-semibold">
                  {stats.full ? 'Beta full' : `${stats.remaining} left`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-amber-300 to-rose-200"
                />
              </div>
            </div>

            {/* Benefits grid */}
            <ul className="mt-10 grid sm:grid-cols-2 gap-x-5 gap-y-3 text-sm">
              {benefits.map((b, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -6 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="flex gap-2.5 items-start text-zinc-200"
                >
                  <div className="h-5 w-5 rounded-full bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="h-3 w-3 text-emerald-300" />
                  </div>
                  <span>{b}</span>
                </motion.li>
              ))}
            </ul>

            {/* CTA */}
            <Button
              size="lg"
              onClick={() => openBeta('PRO', 'pricing')}
              disabled={stats.full}
              className="mt-10 w-full rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              {stats.full ? 'Beta full — join waitlist' : 'Request Beta Access'}
            </Button>

            {/* Pricing-after-beta footer */}
            <div className="mt-8 pt-6 border-t border-white/[0.06] text-center">
              <div className="text-xs uppercase tracking-wider text-zinc-500 mb-1">After beta</div>
              <div className="font-display text-xl text-zinc-200">Pricing coming after beta</div>
              <p className="text-xs text-zinc-500 mt-1.5">
                Early adopters will receive special discounted pricing.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}

/* ---------------- Legacy 3-tier pricing (post-beta) ---------------- */
function LegacyPricing({ onAuth, openBeta }) {
  const plans = [
    {
      name: 'Free',
      price: '€0',
      sub: 'Free forever',
      features: [
        '1 property',
        'QR code',
        'Basic guest guide',
        'Basic AI concierge',
        'Local recommendations',
        'Guest mobile experience',
      ],
      cta: 'Start Free',
      action: () => onAuth('register'),
      accent: false,
    },
    {
      name: 'Pro',
      price: '€9.99',
      sub: '/month',
      tagline: 'Early adopter pricing',
      features: [
        'Up to 5 properties',
        'Unlimited AI concierge',
        'Local guide + AI suggestions',
        'Multilingual support',
        'Analytics',
        'Custom branding',
        'Priority support',
      ],
      cta: 'Request PRO Access',
      action: () => openBeta('PRO', 'pricing'),
      accent: true,
      badge: 'Most popular',
    },
    {
      name: 'Premium',
      price: '€19.99',
      sub: '/month',
      features: [
        'Unlimited properties',
        'White-label PWA',
        'Advanced analytics',
        'Team management',
        'Auto-translations',
        'Dedicated support',
        'Future premium AI features',
      ],
      cta: 'Contact Us',
      action: () => openBeta('PREMIUM', 'pricing'),
      accent: false,
    },
  ]
  return (
    <section id="pricing" className="container py-24 md:py-32 scroll-mt-20">
      <div className="text-center max-w-2xl mx-auto">
        <SectionLabel>Pricing</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">Simple plans, premium results.</h2>
        <p className="mt-5 text-zinc-400 text-lg">Start free. Upgrade anytime as your rentals grow.</p>
      </div>
      <div className="mt-14 grid md:grid-cols-3 gap-5 max-w-5xl mx-auto">
        {plans.map((p, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
            className={`relative rounded-3xl p-8 border transition flex flex-col ${p.accent ? 'border-amber-300/30 bg-gradient-to-b from-amber-300/10 to-transparent shadow-2xl shadow-amber-500/10' : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.04]'}`}>
            {p.badge && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-300 to-rose-200 text-zinc-900 text-[11px] font-semibold tracking-wide px-3 py-1 rounded-full">{p.badge}</div>
            )}
            <div className="font-display text-2xl tracking-tight">{p.name}</div>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="font-display text-5xl tracking-tight">{p.price}</span>
              <span className="text-zinc-500 text-sm">{p.sub}</span>
            </div>
            {p.tagline && (
              <div className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full bg-amber-300/10 border border-amber-300/30 text-amber-200 text-[11px] tracking-wide px-2.5 py-0.5">
                <Sparkles className="h-3 w-3" />
                {p.tagline}
              </div>
            )}
            <ul className="mt-7 space-y-2.5 text-sm">
              {p.features.map((f, j) => (
                <li key={j} className="flex gap-2 text-zinc-300">
                  <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />{f}
                </li>
              ))}
            </ul>
            <Button onClick={p.action} className={`mt-8 w-full rounded-full ${p.accent ? 'bg-white text-zinc-900 hover:bg-zinc-200' : 'bg-white/10 text-white hover:bg-white/15 border border-white/10'}`}>
              {p.cta}
            </Button>
          </motion.div>
        ))}
      </div>
      <p className="text-center text-xs text-zinc-500 mt-8">
        Beta access is currently activated manually. Online payments coming soon.
      </p>
    </section>
  )
}

/* ---------------- Founding Hosts (Beta program) ---------------- */
function FoundingHosts({ onAuth, openBeta }) {
  const [stats, setStats] = useState({ limit: 25, approved: 0, remaining: 25, full: false })
  useEffect(() => {
    api('founding-hosts/stats').then(setStats).catch(() => {})
  }, [])
  const benefits = [
    { icon: Crown, title: 'Free PRO access during beta' },
    { icon: Zap, title: 'Early access to new AI features' },
    { icon: MessageCircle, title: 'Direct feedback influence' },
    { icon: ShieldCheck, title: 'Priority support' },
  ]
  const pct = Math.min(100, Math.round((stats.approved / Math.max(1, stats.limit)) * 100))
  return (
    <section id="founding-hosts" className="container py-24 md:py-28 scroll-mt-20">
      <div className="relative rounded-[2.5rem] overflow-hidden border border-amber-300/20 bg-gradient-to-br from-amber-500/[0.08] via-zinc-950 to-rose-500/[0.06] px-6 md:px-16 py-16 md:py-20">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-20 -left-10 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="absolute -bottom-20 -right-10 h-80 w-80 rounded-full bg-rose-400/10 blur-3xl" />
        </div>
        <div className="relative grid md:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 text-amber-200 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase mb-5">
              <Sparkles className="h-3 w-3" />
              Limited beta · First {stats.limit} hosts
            </div>
            <h2 className="font-display text-4xl md:text-5xl tracking-tight">
              Become a <span className="bg-gradient-to-r from-amber-200 via-rose-200 to-amber-200 bg-clip-text text-transparent">Founding Host</span>
            </h2>
            <p className="mt-5 text-zinc-300 text-lg max-w-xl">
              Limited beta access available for the first <strong>{stats.limit} hosts</strong>. Founding Hosts receive <strong>FREE PRO access during beta</strong> and help shape the future of vacation rental hospitality.
            </p>

            {/* Live counter */}
            <div className="mt-7 max-w-md">
              <div className="flex items-center justify-between text-xs text-zinc-400 mb-2">
                <span>{stats.approved} of {stats.limit} spots taken</span>
                <span className="text-amber-200 font-semibold">
                  {stats.full ? 'Beta full — join waitlist' : `${stats.remaining} spots remaining`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 1.2, ease: 'easeOut' }}
                  className="h-full bg-gradient-to-r from-amber-300 to-rose-200"
                />
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                size="lg"
                onClick={() => openBeta('PRO', 'founding-hosts')}
                className="rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                {stats.full ? 'Join waitlist' : 'Get Early Access'}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => onAuth('register')}
                className="rounded-full bg-white/[0.03] border-white/10 text-white hover:bg-white/[0.08]"
              >
                Try free first
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {benefits.map((b, i) => {
              const Icon = b.icon
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08 }}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-sm p-5"
                >
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-300/30 to-rose-300/20 border border-amber-300/30 flex items-center justify-center mb-3">
                    <Icon className="h-4 w-4 text-amber-200" />
                  </div>
                  <div className="text-sm font-medium leading-snug">{b.title}</div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

function Testimonials() {
  const t = [
    { quote: "Our reviews jumped to 4.9 in two months. Guests love the WiFi tile and the AI knowing the coffee machine.", name: 'Sofia R.', role: 'Villa host · Marbella', initial: 'S' },
    { quote: "Replaced a 12-page paper binder. Setup took 4 minutes. The QR code looks great printed on linen card.", name: 'Marco D.', role: 'Apartment host · Rome', initial: 'M' },
    { quote: "Multilingual concierge alone is worth it. Our German guests actually use the local guide now.", name: 'Anna K.', role: 'Holiday home host · Hvar', initial: 'A' },
  ]
  return (
    <section className="container py-24 md:py-32">
      <div className="max-w-3xl">
        <SectionLabel>Loved by hosts</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">Better stays, <span className="text-zinc-500">better reviews.</span></h2>
      </div>
      <div className="mt-14 grid md:grid-cols-3 gap-5">
        {t.map((x, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
            className="rounded-3xl border border-white/10 bg-white/[0.02] p-7">
            <div className="flex gap-0.5 mb-4">
              {[1, 2, 3, 4, 5].map(s => <Star key={s} className="h-4 w-4 fill-amber-400 text-amber-400" />)}
            </div>
            <p className="text-zinc-200 leading-relaxed">"{x.quote}"</p>
            <div className="mt-6 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-amber-300 to-rose-200 flex items-center justify-center text-zinc-900 font-semibold">{x.initial}</div>
              <div>
                <div className="text-sm font-medium">{x.name}</div>
                <div className="text-xs text-zinc-500">{x.role}</div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

function FAQ() {
  const items = [
    { q: 'Do guests need to install an app?', a: 'No. They scan the QR code with the camera and instantly open a beautiful mobile web app. They can optionally save it to home screen for an app-like feel.' },
    { q: 'Which languages does the AI concierge support?', a: 'The guest UI is available in English, Hrvatski, Deutsch, Italiano, Français and Español. The AI replies in your guest\'s selected language automatically.' },
    { q: 'Can I edit my property content after printing the QR?', a: 'Yes. The QR is dynamic — it always points to the latest version of your guest page. Update WiFi, check-in, recommendations anytime; guests always see fresh info.' },
    { q: 'How accurate are the local recommendations?', a: 'We pull from Google Maps for verified businesses with real ratings, photos and addresses — no AI hallucinations. You can also add your own picks manually.' },
    { q: 'Is my guest data private?', a: 'Yes. Guests don\'t need to log in or share personal info. We only track anonymous events (scans, AI questions) so you can improve their experience.' },
    { q: 'How long does setup take?', a: 'About 3 minutes per property. Add a name, photos, WiFi, check-in, and a few recommendations. The AI fills in the rest using your property location.' },
  ]
  return (
    <section id="faq" className="container py-24 md:py-32 scroll-mt-20">
      <div className="max-w-3xl mx-auto text-center">
        <SectionLabel>FAQ</SectionLabel>
        <h2 className="font-display text-4xl md:text-6xl tracking-tight">Questions, answered.</h2>
      </div>
      <div className="mt-12 max-w-2xl mx-auto">
        <Accordion type="single" collapsible className="rounded-3xl border border-white/10 bg-white/[0.02] divide-y divide-white/5">
          {items.map((it, i) => (
            <AccordionItem key={i} value={`f${i}`} className="border-0 px-6">
              <AccordionTrigger className="text-left hover:no-underline py-5 text-base">{it.q}</AccordionTrigger>
              <AccordionContent className="text-zinc-400 pb-5 leading-relaxed">{it.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}

function CTAFooter({ onAuth, openBeta }) {
  return (
    <section className="container py-24 md:py-32">
      <div className="rounded-[2.5rem] border border-white/10 bg-gradient-to-br from-amber-300/10 via-zinc-900 to-violet-500/10 p-12 md:p-20 text-center relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-500/10 to-transparent" />
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
          <Sparkles className="h-8 w-8 text-amber-300 mx-auto mb-5" />
          <h2 className="font-display text-4xl md:text-7xl tracking-tight max-w-3xl mx-auto leading-[0.95]">
            {INVITE_ONLY_BETA ? 'Be a Founding Host.' : 'Start Free Today.'}
          </h2>
          <p className="mt-6 text-lg text-zinc-400 max-w-xl mx-auto">
            {INVITE_ONLY_BETA
              ? 'Limited beta access. Get FREE PRO during beta and help shape the future of guest experience.'
              : 'Join hosts who replaced their paper guidebook with a premium AI concierge. No credit card required.'}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {INVITE_ONLY_BETA ? (
              <>
                <Button
                  size="lg"
                  onClick={() => openBeta?.('PRO', 'cta-footer')}
                  className="rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0 px-8 h-12"
                >
                  <Sparkles className="h-4 w-4 mr-2" />Request Beta Access
                </Button>
                <Button size="lg" variant="outline" onClick={() => onAuth('login')} className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 px-8 h-12">
                  Sign in
                </Button>
              </>
            ) : (
              <>
                <Button size="lg" onClick={() => onAuth('register')} className="rounded-full bg-white text-zinc-900 hover:bg-zinc-200 px-8 h-12">
                  Sign up free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" onClick={() => onAuth('login')} className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 px-8 h-12">
                  Sign in
                </Button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  )
}

function LandingFooter() {
  return (
    <footer className="border-t border-white/5 mt-12">
      <div className="container py-10 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="text-zinc-500 text-sm">© {new Date().getFullYear()} StayPilot</span>
        </div>
        <div className="flex items-center gap-6 text-sm text-zinc-500">
          <a href="mailto:hello@staypilot.app" className="hover:text-zinc-300 transition">Contact</a>
          <span>Built with love for hosts worldwide.</span>
        </div>
      </div>
    </footer>
  )
}

/* ---------------- Auth Modal ---------------- */
function AuthDialog({ open, mode, onClose, onSuccess, openBeta }) {
  // In invite-only mode the two tabs are "Sign in" (existing users) and
  // "Activate beta" (approved Founding Hosts that need to create their account).
  // Default tab honors the requested mode: "register" → activate, otherwise login.
  const computedInitial = (mode === 'register' ? (INVITE_ONLY_BETA ? 'activate' : 'register') : 'login')
  const [tab, setTab] = useState(computedInitial)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [needsActivate, setNeedsActivate] = useState(false)

  useEffect(() => {
    setTab(mode === 'register' ? (INVITE_ONLY_BETA ? 'activate' : 'register') : 'login')
    setNeedsActivate(false)
  }, [mode, open])

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setNeedsActivate(false)
    try {
      const isLogin = tab === 'login'
      const path = isLogin ? 'auth/login' : 'auth/register'
      const body = isLogin ? { email, password } : { email, password, name: name || email.split('@')[0] }
      const { token, user } = await api(path, { method: 'POST', body })
      onSuccess(token, user)
      toast.success(isLogin ? 'Welcome back!' : '🎉 Account activated — welcome to PRO!')
    } catch (err) {
      // Smart hint: invalid credentials in invite-only mode usually means
      // the user was approved but hasn't created their password yet.
      if (tab === 'login' && INVITE_ONLY_BETA && /invalid/i.test(err.message || '')) {
        setNeedsActivate(true)
        toast.error('No account found for this email.', {
          description: 'If you were approved as a Founding Host, switch to "Activate beta" to set your password.',
          duration: 7000,
        })
      } else if (err?.code === 'invite_only') {
        toast.error('Your email is not approved yet.', {
          description: 'Click "Request Beta Access" below to apply for a Founding Host spot.',
          duration: 7000,
        })
      } else {
        toast.error(err.message)
      }
    }
    finally { setLoading(false) }
  }

  const titleByTab = {
    login: 'Sign in',
    activate: 'Activate beta access',
    register: 'Create your host account',
  }
  const descByTab = {
    login: INVITE_ONLY_BETA
      ? 'Sign in to manage your properties. If you were just approved, switch to "Activate beta".'
      : 'Sign in to manage your properties.',
    activate: 'Set your password to activate your Founding Host PRO access.',
    register: 'Join StayPilot in seconds. No credit card required.',
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {titleByTab[tab] || 'Sign in'}
          </DialogTitle>
          <DialogDescription>{descByTab[tab]}</DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => { setTab(v); setNeedsActivate(false) }} className="mt-2">
          <TabsList className="grid grid-cols-2 w-full rounded-full">
            <TabsTrigger value="login" className="rounded-full">Sign in</TabsTrigger>
            <TabsTrigger value={INVITE_ONLY_BETA ? 'activate' : 'register'} className="rounded-full">
              {INVITE_ONLY_BETA ? 'Activate beta' : 'Sign up'}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Smart hint banner: shows after a failed login when invite-only is on */}
        {needsActivate && (
          <div className="mt-3 rounded-xl border border-amber-300/40 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-medium text-amber-900 dark:text-amber-200">Approved but no password yet?</div>
              <div className="text-xs text-amber-800/80 dark:text-amber-200/80 mt-0.5">
                Switch to <strong>Activate beta</strong> to set your password and finish setup.
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => { setTab('activate'); setNeedsActivate(false) }}
              className="rounded-full h-7 text-xs"
            >
              Activate beta
            </Button>
          </div>
        )}

        <form onSubmit={submit} className="space-y-3 mt-4">
          {(tab === 'register' || tab === 'activate') && !INVITE_ONLY_BETA && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Sofia" className="rounded-xl" />
            </div>
          )}
          {tab === 'activate' && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Your name <span className="text-muted-foreground font-normal">(optional)</span></Label>
              <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Sofia" className="rounded-xl" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">{tab === 'activate' ? 'Approved email' : 'Email'}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              placeholder={tab === 'activate' ? 'The email you used to request beta' : 'you@host.com'}
              className="rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">{tab === 'activate' ? 'Choose a password' : 'Password'}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              placeholder="At least 6 characters"
              className="rounded-xl"
            />
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={loading}>
            {loading
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : (tab === 'login' ? 'Sign in' : tab === 'activate' ? '🚀 Activate PRO access' : 'Create account')}
          </Button>
        </form>

        {INVITE_ONLY_BETA && (
          <div className="mt-4 pt-4 border-t text-center">
            <p className="text-xs text-muted-foreground mb-2">Don't have access yet?</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => { onClose(); setTimeout(() => openBeta?.('PRO', 'auth-dialog'), 220) }}
              className="rounded-full"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />Request Beta Access
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- Dashboard Shell ---------------- */
function Dashboard({ user, token, onLogout }) {
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [upgradeMeta, setUpgradeMeta] = useState({ reason: '', requiredPlan: 'PRO' })
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState(false)

  const plan = user?.plan || 'FREE'
  const limits = useMemo(() => getLimits(plan), [plan])
  const isAdmin = !!user?.is_admin

  // Show welcome modal once for newly approved Founding Hosts
  useEffect(() => {
    if (user?.welcomePending === true) {
      setWelcomeOpen(true)
    }
  }, [user?.welcomePending])

  const dismissWelcome = useCallback(async () => {
    setWelcomeOpen(false)
    try { await api('auth/welcome-shown', { method: 'POST', token }) }
    catch { /* non-blocking */ }
  }, [token])

  const openUpgrade = useCallback((reason = '', requiredPlan = 'PRO') => {
    setUpgradeMeta({ reason, requiredPlan })
    setUpgradeOpen(true)
  }, [])

  const handleApiError = useCallback((e) => {
    if (e?.code === 'plan_required' || e?.status === 402) {
      openUpgrade(e.message || 'Upgrade required', e.requiredPlan || 'PRO')
    } else {
      toast.error(e?.message || 'Something went wrong')
    }
  }, [openUpgrade])

  const ctxValue = useMemo(
    () => ({ user, plan, limits, isAdmin, openUpgrade, handleApiError }),
    [user, plan, limits, isAdmin, openUpgrade, handleApiError]
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const { properties } = await api('properties', { token })
      setProperties(properties || [])
    } catch (e) { handleApiError(e) }
    finally { setLoading(false) }
  }, [token, handleApiError])
  useEffect(() => { refresh() }, [refresh])

  const atPropertyLimit = properties.length >= (limits.maxProperties === Infinity ? Number.MAX_SAFE_INTEGER : limits.maxProperties)

  const onNewPropertyClick = () => {
    if (atPropertyLimit) {
      openUpgrade(
        `Your ${plan} plan allows ${limits.maxProperties === 1 ? '1 property' : `${limits.maxProperties} properties`}. Upgrade to Pro for unlimited properties.`,
        'PRO'
      )
      return
    }
    setCreating(true)
  }

  const createProperty = async (name) => {
    try {
      const { property } = await api('properties', { method: 'POST', token, body: { name } })
      setProperties(p => [property, ...p])
      setEditingId(property.id)
      setCreating(false)
      toast.success('Property created')
    } catch (e) { handleApiError(e); setCreating(false) }
  }

  if (editingId) {
    return (
      <PlanCtx.Provider value={ctxValue}>
        <PropertyEditor token={token} propertyId={editingId} onBack={() => { setEditingId(null); refresh() }} />
        <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} currentPlan={plan} reason={upgradeMeta.reason} requiredPlan={upgradeMeta.requiredPlan} userEmail={user?.email} userName={user?.name} />
        <WelcomeModal
          open={welcomeOpen}
          onClose={dismissWelcome}
          onCreateProperty={() => { setEditingId(null); setTimeout(() => setCreating(true), 50) }}
          onExploreFeatures={() => setUpgradeOpen(true)}
        />
      </PlanCtx.Provider>
    )
  }

  return (
    <PlanCtx.Provider value={ctxValue}>
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 z-30 glass">
        <div className="container flex items-center justify-between py-3">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user?.is_admin && (
              <Button variant="outline" size="sm" onClick={() => window.location.href = '/admin'} className="rounded-full hidden md:inline-flex">
                <ShieldCheck className="h-4 w-4 mr-1.5" />Admin
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFeedbackOpen(true)}
              className="rounded-full hidden md:inline-flex border-violet-200 dark:border-violet-900/40 text-violet-700 dark:text-violet-300 bg-violet-50/60 dark:bg-violet-950/20 hover:bg-violet-100 dark:hover:bg-violet-900/30"
            >
              <MessageCircle className="h-4 w-4 mr-1.5" />Send Feedback
            </Button>
            {plan === 'FREE' && (
              <Button
                size="sm"
                onClick={() => openUpgrade('', 'PRO')}
                className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-95 text-white border-0 hidden sm:inline-flex"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />Upgrade
              </Button>
            )}
            <div className="hidden md:flex items-center gap-2 text-sm pl-2">
              <div className="h-8 w-8 rounded-full bg-gradient-to-br from-zinc-700 to-zinc-900 dark:from-zinc-200 dark:to-zinc-400 flex items-center justify-center text-white dark:text-zinc-900 text-xs font-semibold">
                {(user?.name || user?.email || '?').charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col leading-tight">
                <span className="font-medium">{user?.name || user?.email}</span>
                <PlanBadge plan={plan} />
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onLogout} className="rounded-full"><LogOut className="h-4 w-4 mr-1.5" />Sign out</Button>
          </div>
        </div>
      </header>

      <div className="container py-10">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
          <div>
            <p className="text-sm text-muted-foreground">Welcome back</p>
            <h1 className="font-display text-4xl md:text-5xl tracking-tight mt-1">Hi {user?.name?.split(' ')[0] || 'there'} 👋</h1>
            <p className="text-muted-foreground mt-2">
              Your portfolio of digital concierges, all in one place.
              {limits.maxProperties !== Infinity && (
                <span className="ml-2 text-xs">
                  · <span className="font-medium">{properties.length}/{limits.maxProperties}</span> properties used
                </span>
              )}
            </p>
          </div>
          <Button onClick={onNewPropertyClick} size="lg" className="rounded-full">
            {atPropertyLimit ? <Lock className="h-4 w-4 mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
            New property
          </Button>
        </motion.div>

        {plan === 'FREE' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 rounded-3xl border border-violet-200/50 dark:border-violet-500/20 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 dark:from-violet-950/30 dark:via-background dark:to-fuchsia-950/30 p-5 md:p-6 flex flex-col md:flex-row items-start md:items-center gap-4"
          >
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shrink-0 shadow-md">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-display text-lg font-semibold">You're on the Free plan</div>
              <p className="text-sm text-muted-foreground mt-0.5">
                Upgrade to Pro to unlock the AI Concierge, analytics, multilingual guests, AI suggestions and unlimited properties.
              </p>
            </div>
            <Button
              onClick={() => openUpgrade('', 'PRO')}
              className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-95 text-white border-0 w-full md:w-auto"
            >
              See plans <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </motion.div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map(i => <div key={i} className="aspect-[4/3] rounded-3xl bg-muted animate-pulse" />)}
          </div>
        ) : properties.length === 0 ? (
          <Card className="p-12 text-center border-dashed rounded-3xl">
            <CardHeader className="items-center">
              <div className="h-16 w-16 rounded-2xl bg-secondary flex items-center justify-center mb-4">
                <Building2 className="h-8 w-8 text-muted-foreground" />
              </div>
              <CardTitle className="font-display text-2xl">No properties yet</CardTitle>
              <CardDescription>Create your first property and get a QR code in seconds.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={onNewPropertyClick} className="rounded-full"><Plus className="h-4 w-4 mr-2" />Create your first property</Button>
            </CardContent>
          </Card>
        ) : (
          <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {properties.map(p => <PropertyCard key={p.id} property={p} onEdit={() => setEditingId(p.id)} token={token} onChange={refresh} />)}
          </motion.div>
        )}
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Create a new property</DialogTitle>
            <DialogDescription>Give it a name. You can fill in everything else next.</DialogDescription>
          </DialogHeader>
          <NewPropertyForm onCreate={createProperty} />
        </DialogContent>
      </Dialog>

      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} currentPlan={plan} reason={upgradeMeta.reason} requiredPlan={upgradeMeta.requiredPlan} userEmail={user?.email} userName={user?.name} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} token={token} />
      <WelcomeModal
        open={welcomeOpen}
        onClose={dismissWelcome}
        onCreateProperty={onNewPropertyClick}
        onExploreFeatures={() => openUpgrade('Discover everything you can do with PRO during your Founding Host trial.', 'PRO')}
      />

      {/* Floating Feedback button (beta) */}
      <motion.button
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setFeedbackOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-foreground text-background shadow-2xl px-4 h-12 text-sm font-medium hover:opacity-90 group"
      >
        <MessageCircle className="h-4 w-4 group-hover:rotate-[-6deg] transition-transform" />
        <span className="hidden sm:inline">Send Feedback</span>
        <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/30 hidden sm:inline">Beta</span>
      </motion.button>
    </div>
    </PlanCtx.Provider>
  )
}

function NewPropertyForm({ onCreate }) {
  const [name, setName] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name.trim()) }} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Property name</Label>
        <Input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Seaside Villa Marbella" required className="rounded-xl" />
      </div>
      <Button type="submit" className="w-full rounded-full">Create</Button>
    </form>
  )
}

function PropertyCard({ property, onEdit, token, onChange }) {
  const [showQR, setShowQR] = useState(false)
  const photo = property.photos?.[0]
  const guestUrl = getGuestUrl(property.id)

  const remove = async (e) => {
    e.stopPropagation()
    if (!confirm('Delete this property? This cannot be undone.')) return
    try { await api(`properties/${property.id}`, { method: 'DELETE', token }); toast.success('Deleted'); onChange() }
    catch (e) { toast.error(e.message) }
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -4 }} transition={{ duration: 0.3 }}>
      <Card className="overflow-hidden group cursor-pointer rounded-3xl luxe-shadow border-0 bg-card" onClick={onEdit}>
        <div className="aspect-[4/3] bg-muted relative overflow-hidden">
          {photo ? (
            <img src={photo} alt={property.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-700" />
          ) : (
            <div className="flex items-center justify-center h-full bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-zinc-800 dark:to-zinc-900 text-muted-foreground">
              <ImageIcon className="h-12 w-12" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent" />
          <div className="absolute top-3 right-3 flex gap-1.5">
            <Button size="icon" variant="secondary" className="h-9 w-9 rounded-full glass border-white/30" onClick={(e) => { e.stopPropagation(); setShowQR(true) }}>
              <QrCode className="h-4 w-4" />
            </Button>
          </div>
          <div className="absolute bottom-3 left-3 right-3 text-white">
            <h3 className="font-display font-semibold text-xl truncate drop-shadow">{property.name}</h3>
            <p className="text-sm opacity-90 flex items-center gap-1 truncate"><MapPin className="h-3 w-3" />{property.location?.city || 'Add location'}</p>
          </div>
        </div>
        <CardContent className="p-4 flex gap-2">
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); onEdit() }} className="flex-1 rounded-full"><Edit3 className="h-3.5 w-3.5 mr-1.5" />Edit</Button>
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); window.open(`/g/${property.id}`, '_blank') }} className="rounded-full"><Eye className="h-3.5 w-3.5 mr-1.5" />Preview</Button>
          <Button size="sm" variant="ghost" onClick={remove} className="rounded-full"><Trash2 className="h-3.5 w-3.5" /></Button>
        </CardContent>
      </Card>
      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent className="sm:max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Guest QR</DialogTitle>
            <DialogDescription>Print and place inside the property.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-2">
            <div className="bg-white p-6 rounded-2xl"><QRCode value={guestUrl} size={200} /></div>
            <div className="w-full">
              <Label className="text-xs">Guest link</Label>
              <div className="flex gap-2 mt-1">
                <Input readOnly value={guestUrl} className="text-xs rounded-xl" />
                <Button size="icon" variant="outline" className="rounded-xl" onClick={() => copyToClipboard(guestUrl).then(ok => ok ? toast.success('Copied!') : toast.error('Could not copy'))}><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex gap-2 w-full">
              <Button variant="outline" className="flex-1 rounded-full" onClick={() => window.open(guestUrl, '_blank')}><ExternalLink className="h-4 w-4 mr-2" />Open</Button>
              <Button className="flex-1 rounded-full" onClick={() => printQR(guestUrl, property.name)}><QrCode className="h-4 w-4 mr-2" />Print</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}

function printQR(url, name) {
  const w = window.open('', '_blank', 'width=600,height=800')
  if (!w) return
  w.document.write(`<html><head><title>QR — ${name}</title><style>body{font-family:-apple-system,sans-serif;text-align:center;padding:40px}h1{font-weight:600}img{margin-top:20px}</style></head><body><h1>${name}</h1><p>Scan for your digital guidebook</p><img src="https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(url)}" /><p style="font-size:12px;color:#666;margin-top:30px">${url}</p></body></html>`)
  w.document.close()
  setTimeout(() => w.print(), 500)
}

/* ---------------- Property Editor ---------------- */
const KNOWLEDGE_CATEGORIES = [
  { value: 'bedding', label: 'Bedding (pillows, blankets)' },
  { value: 'outdoor', label: 'Outdoor (cushions, garden)' },
  { value: 'heating', label: 'Heating' },
  { value: 'ac', label: 'Air conditioning' },
  { value: 'grill', label: 'Grill / BBQ' },
  { value: 'pool', label: 'Pool' },
  { value: 'sauna', label: 'Sauna / Hot tub' },
  { value: 'trash', label: 'Trash & recycling' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'appliances', label: 'Appliances' },
  { value: 'wifi', label: 'WiFi & tech' },
  { value: 'safety', label: 'Safety & emergency' },
  { value: 'other', label: 'Other' },
]

const SECTIONS = [
  { key: 'overview', label: 'Overview', icon: Home },
  { key: 'photos', label: 'Photos', icon: ImageIcon },
  { key: 'stay', label: 'Stay info', icon: KeyRound },
  { key: 'rules', label: 'Rules & parking', icon: BookOpen },
  { key: 'knowledge', label: 'House info', icon: Sparkles },
  { key: 'recs', label: 'Recommendations', icon: Compass },
  { key: 'faq', label: 'FAQ & contacts', icon: MessageCircle },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
]

function PropertyEditor({ token, propertyId, onBack }) {
  const { plan, limits, openUpgrade, handleApiError } = usePlan()
  const [property, setProperty] = useState(null)
  const [section, setSection] = useState('overview')
  const [saving, setSaving] = useState(false)
  const [analytics, setAnalytics] = useState(null)
  const [previewKey, setPreviewKey] = useState(0) // to refresh iframe
  const [showFullPreview, setShowFullPreview] = useState(false)
  const [aiTestOpen, setAiTestOpen] = useState(false)
  const [showQR, setShowQR] = useState(false)

  const guestUrl = getGuestUrl(propertyId)

  useEffect(() => {
    api(`properties/${propertyId}`, { token })
      .then(({ property }) => setProperty(property))
      .catch(e => handleApiError(e))
  }, [propertyId])

  useEffect(() => {
    if (section === 'analytics' && propertyId && limits.analytics) {
      api(`analytics/${propertyId}`, { token }).then(setAnalytics).catch(() => {})
    }
  }, [section, propertyId, limits.analytics])

  const update = useCallback((patch) => setProperty(p => ({ ...p, ...patch })), [])

  const save = async () => {
    setSaving(true)
    try {
      // Auto-geocode if missing
      let toSave = property
      if ((!property.location?.lat || !property.location?.lng) && (property.location?.address || property.location?.city)) {
        const q = [property.location?.address, property.location?.city, property.location?.country].filter(Boolean).join(', ')
        try {
          const geo = await api(`geocode?q=${encodeURIComponent(q)}`)
          if (geo.lat && geo.lng) {
            toSave = { ...property, location: { ...property.location, lat: geo.lat, lng: geo.lng } }
            setProperty(toSave)
          }
        } catch {}
      }
      await api(`properties/${propertyId}`, { method: 'PUT', token, body: toSave })
      toast.success('Saved')
      setPreviewKey(k => k + 1)
    } catch (e) { handleApiError(e) }
    finally { setSaving(false) }
  }

  if (!property) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )

  const photo = property.photos?.[0] || HERO_IMAGES[0]

  return (
    <div className="min-h-screen bg-background relative">
      {/* Top bar */}
      <header className="sticky top-0 z-30 glass border-b">
        <div className="container flex items-center justify-between py-3 gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="sm" onClick={onBack} className="rounded-full"><ArrowLeft className="h-4 w-4 mr-1" />Back</Button>
            <Separator orientation="vertical" className="h-6 hidden md:block" />
            <Logo />
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowQR(true)} className="rounded-full hidden md:inline-flex"><QrCode className="h-4 w-4 mr-1.5" />QR</Button>
            <Button size="sm" variant="outline" onClick={() => setShowFullPreview(true)} className="rounded-full"><Smartphone className="h-4 w-4 mr-1.5" />Preview</Button>
            <Button size="sm" onClick={save} disabled={saving} className="rounded-full">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save changes'}
            </Button>
          </div>
        </div>
      </header>

      {/* Hero preview */}
      <div className="relative h-[260px] md:h-[340px] overflow-hidden">
        <motion.img
          key={photo}
          src={photo}
          initial={{ scale: 1.05, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1 }}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/30 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-background/80 via-transparent to-transparent" />
        <div className="container relative h-full flex items-end pb-8">
          <div>
            <Badge variant="secondary" className="rounded-full mb-3 glass">
              <span className="h-2 w-2 rounded-full bg-emerald-500 mr-2 animate-pulse" /> Live
            </Badge>
            <h1 className="font-display text-4xl md:text-6xl font-semibold tracking-tight max-w-2xl drop-shadow-sm">
              {property.name}
            </h1>
            <p className="text-muted-foreground mt-2 flex items-center gap-1.5"><MapPin className="h-4 w-4" />
              {[property.location?.city, property.location?.country].filter(Boolean).join(', ') || 'Add a location to enable maps & weather'}
            </p>
          </div>
        </div>
      </div>

      <div className="container py-8">
        <div className="grid grid-cols-1 xl:grid-cols-[220px_1fr_360px] gap-6">
          {/* Sidebar nav */}
          <aside className="hidden xl:block">
            <div className="sticky top-24 space-y-1">
              {SECTIONS.map(s => {
                const Icon = s.icon
                const active = section === s.key
                const isLocked =
                  (s.key === 'analytics' && !limits.analytics)
                const onClick = () => {
                  if (isLocked) {
                    openUpgrade('Analytics is a Pro feature. Upgrade to see scans, AI questions, and trends.', 'PRO')
                    return
                  }
                  setSection(s.key)
                }
                return (
                  <button key={s.key} onClick={onClick}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-accent hover:text-foreground'} ${isLocked ? 'opacity-70' : ''}`}>
                    <Icon className="h-4 w-4" />
                    <span className="flex-1 text-left">{s.label}</span>
                    {isLocked && <Lock className="h-3 w-3" />}
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Main editor */}
          <main className="min-w-0">
            <div className="xl:hidden mb-4 flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4">
              {SECTIONS.map(s => {
                const isLocked = s.key === 'analytics' && !limits.analytics
                const onClick = () => {
                  if (isLocked) {
                    openUpgrade('Analytics is a Pro feature. Upgrade to see scans, AI questions, and trends.', 'PRO')
                    return
                  }
                  setSection(s.key)
                }
                return (
                  <button key={s.key} onClick={onClick}
                    className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition flex items-center gap-1.5 ${section === s.key ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'} ${isLocked ? 'opacity-70' : ''}`}>
                    {s.label}
                    {isLocked && <Lock className="h-3 w-3" />}
                  </button>
                )
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div key={section} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                {section === 'overview' && <OverviewTab property={property} update={update} />}
                {section === 'photos' && <PhotosEditor photos={property.photos || []} onChange={(photos) => update({ photos })} />}
                {section === 'stay' && <StayTab property={property} update={update} />}
                {section === 'rules' && <RulesTab property={property} update={update} />}
                {section === 'knowledge' && <KnowledgeTab property={property} update={update} />}
                {section === 'recs' && <RecsTab token={token} propertyId={propertyId} property={property} update={update} />}
                {section === 'faq' && <FAQTab property={property} update={update} />}
                {section === 'analytics' && (limits.analytics
                  ? <AnalyticsView data={analytics} />
                  : <LockedFeatureCard
                      title="Analytics"
                      description="See QR scans, AI questions, WiFi copies and 7-day trends. Upgrade to Pro to unlock real-time insights."
                      onUpgrade={() => openUpgrade('Analytics is a Pro feature. Upgrade to see scans, AI questions, and trends.', 'PRO')}
                    />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Live phone preview */}
          <aside className="hidden xl:block">
            <div className="sticky top-24">
              <div className="flex items-center justify-between mb-3 px-2">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Live preview</div>
                  <div className="font-medium text-sm flex items-center gap-1.5"><Smartphone className="h-3.5 w-3.5" />Guest experience</div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setPreviewKey(k => k + 1)} className="h-8 w-8 rounded-full"><RefreshCw className="h-3.5 w-3.5" /></Button>
              </div>
              <div className="phone-frame mx-auto">
                <div className="phone-screen">
                  <iframe key={previewKey} src={`/g/${propertyId}`} className="w-full h-full border-0" title="Guest preview" />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground text-center mt-3 px-4">Save to refresh preview with the latest content.</p>
            </div>
          </aside>
        </div>
      </div>

      {/* Floating AI Test button */}
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => {
          if (!limits.aiConcierge) {
            openUpgrade('AI Concierge is a Pro feature. Upgrade to give your guests 24/7 AI support in 6 languages.', 'PRO')
            return
          }
          setAiTestOpen(true)
        }}
        className={`fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full ${limits.aiConcierge ? 'bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-zinc-100 dark:to-zinc-300 text-white dark:text-zinc-900' : 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white'} shadow-2xl flex items-center justify-center group`}
      >
        {limits.aiConcierge ? (
          <Sparkles className="h-5 w-5 group-hover:rotate-12 transition-transform" />
        ) : (
          <Lock className="h-5 w-5" />
        )}
        <span className="absolute right-full mr-3 whitespace-nowrap bg-foreground text-background text-xs font-medium px-3 py-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          {limits.aiConcierge ? 'Test AI concierge' : 'AI Concierge — Upgrade to Pro'}
        </span>
      </motion.button>

      {/* Dialogs */}
      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent className="sm:max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Guest QR</DialogTitle>
            <DialogDescription>Print and place inside the property.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-2">
            <div className="bg-white p-6 rounded-2xl"><QRCode value={guestUrl} size={200} /></div>
            <div className="w-full">
              <Label className="text-xs">Guest link</Label>
              <div className="flex gap-2 mt-1">
                <Input readOnly value={guestUrl} className="text-xs rounded-xl" />
                <Button size="icon" variant="outline" className="rounded-xl" onClick={() => copyToClipboard(guestUrl).then(ok => ok ? toast.success('Copied!') : toast.error('Could not copy'))}><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex gap-2 w-full">
              <Button variant="outline" className="flex-1 rounded-full" onClick={() => window.open(guestUrl, '_blank')}><ExternalLink className="h-4 w-4 mr-2" />Open</Button>
              <Button className="flex-1 rounded-full" onClick={() => printQR(guestUrl, property.name)}><QrCode className="h-4 w-4 mr-2" />Print</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <FullPreviewDialog open={showFullPreview} onClose={() => setShowFullPreview(false)} url={`/g/${propertyId}`} key2={previewKey} />

      <AITestSheet open={aiTestOpen} onClose={() => setAiTestOpen(false)} propertyId={propertyId} propertyName={property.name} />
    </div>
  )
}

/* ---------------- Editor Tabs ---------------- */
function OverviewTab({ property, update }) {
  const [geocoding, setGeocoding] = useState(false)

  const detectLocation = async () => {
    const q = [property.location?.address, property.location?.city, property.location?.country].filter(Boolean).join(', ')
    if (!q) return toast.error('Enter at least a city first')
    setGeocoding(true)
    try {
      const geo = await api(`geocode?q=${encodeURIComponent(q)}`)
      update({ location: { ...property.location, lat: geo.lat, lng: geo.lng } })
      toast.success('Location detected')
    } catch (e) { toast.error('Could not find that address') }
    finally { setGeocoding(false) }
  }

  const located = property.location?.lat && property.location?.lng

  return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardContent className="p-6 md:p-8 space-y-5">
        <div className="space-y-1.5">
          <Label>Property name</Label>
          <Input value={property.name} onChange={e => update({ name: e.target.value })} className="rounded-xl text-lg font-medium" />
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea rows={4} value={property.description} onChange={e => update({ description: e.target.value })} placeholder="Cozy 2BR villa with sea view…" className="rounded-xl" />
        </div>
        <Separator />
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <Label className="text-base">Location</Label>
              <p className="text-xs text-muted-foreground mt-0.5">Coordinates auto-detected for maps & weather</p>
            </div>
            <Button size="sm" variant="outline" onClick={detectLocation} disabled={geocoding} className="rounded-full">
              {geocoding ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Search className="h-3.5 w-3.5 mr-1.5" />}
              Detect
            </Button>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label className="text-xs">Address</Label><Input value={property.location?.address || ''} onChange={e => update({ location: { ...property.location, address: e.target.value, lat: null, lng: null } })} placeholder="Calle Marina 14" className="rounded-xl" /></div>
            <div className="space-y-1.5"><Label className="text-xs">City</Label><Input value={property.location?.city || ''} onChange={e => update({ location: { ...property.location, city: e.target.value, lat: null, lng: null } })} placeholder="Marbella" className="rounded-xl" /></div>
            <div className="space-y-1.5 md:col-span-2"><Label className="text-xs">Country</Label><Input value={property.location?.country || ''} onChange={e => update({ location: { ...property.location, country: e.target.value, lat: null, lng: null } })} placeholder="Spain" className="rounded-xl" /></div>
          </div>
          {located && (
            <div className="mt-3 inline-flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 rounded-full">
              <MapPin className="h-3 w-3" /> Located: {property.location.lat.toFixed(4)}, {property.location.lng.toFixed(4)}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function StayTab({ property, update }) {
  return (
    <div className="space-y-4">
      <Card className="rounded-3xl border-0 luxe-shadow">
        <CardContent className="p-6 md:p-8 space-y-5">
          <div>
            <Label className="text-base">WiFi</Label>
            <p className="text-xs text-muted-foreground mb-3">Guests will see a one-tap copy button</p>
            <div className="grid md:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label className="text-xs">Network (SSID)</Label><Input value={property.wifi?.ssid || ''} onChange={e => update({ wifi: { ...property.wifi, ssid: e.target.value } })} className="rounded-xl" /></div>
              <div className="space-y-1.5"><Label className="text-xs">Password</Label><Input value={property.wifi?.password || ''} onChange={e => update({ wifi: { ...property.wifi, password: e.target.value } })} className="rounded-xl" /></div>
            </div>
          </div>
          <Separator />
          <div className="space-y-1.5"><Label>Check-in instructions</Label><Textarea rows={4} value={property.checkIn} onChange={e => update({ checkIn: e.target.value })} placeholder="Arrive after 3pm. Lockbox code 1234 to the right of the front door." className="rounded-xl" /></div>
          <div className="space-y-1.5"><Label>Check-out instructions</Label><Textarea rows={4} value={property.checkOut} onChange={e => update({ checkOut: e.target.value })} placeholder="Leave keys in the lockbox by 11am." className="rounded-xl" /></div>
        </CardContent>
      </Card>
      <ListEditor title="Appliance instructions" items={property.appliances || []} onChange={(appliances) => update({ appliances })}
        fields={[{ key: 'title', label: 'Appliance', placeholder: 'Coffee machine' }, { key: 'instructions', label: 'How to use', placeholder: 'Add water, press the green button…', textarea: true }]} />
    </div>
  )
}

function RulesTab({ property, update }) {
  return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardContent className="p-6 md:p-8 space-y-5">
        <div className="space-y-1.5"><Label>House rules</Label><Textarea rows={5} value={property.houseRules} onChange={e => update({ houseRules: e.target.value })} placeholder="No smoking, no parties, quiet hours after 10pm." className="rounded-xl" /></div>
        <div className="space-y-1.5"><Label>Parking instructions</Label><Textarea rows={5} value={property.parking} onChange={e => update({ parking: e.target.value })} placeholder="Free parking in front of the house. Spot #4." className="rounded-xl" /></div>
      </CardContent>
    </Card>
  )
}

function FAQTab({ property, update }) {
  return (
    <div className="space-y-4">
      <ListEditor title="FAQ" items={property.faq || []} onChange={(faq) => update({ faq })}
        fields={[{ key: 'q', label: 'Question', placeholder: 'Is there an iron?' }, { key: 'a', label: 'Answer', placeholder: 'Yes, in the closet under the stairs.', textarea: true }]} />
      <ListEditor title="Emergency contacts" items={property.emergencyContacts || []} onChange={(emergencyContacts) => update({ emergencyContacts })}
        fields={[{ key: 'name', label: 'Label', placeholder: 'Host (24/7)' }, { key: 'phone', label: 'Phone', placeholder: '+34 600 000 000' }]} />
    </div>
  )
}

/* ---------------- House Knowledge Base Tab ---------------- */
function KnowledgeTab({ property, update }) {
  const items = property.houseKnowledge || []
  const set = (next) => update({ houseKnowledge: next })

  const addItem = (preset = {}) => {
    set([...items, { id: crypto.randomUUID?.() || String(Date.now()), category: preset.category || 'other', title: preset.title || '', content: preset.content || '' }])
  }

  const QUICK_TEMPLATES = [
    { category: 'bedding', title: 'Extra pillows & blankets' },
    { category: 'heating', title: 'How to use the heating' },
    { category: 'ac', title: 'Air conditioning controls' },
    { category: 'grill', title: 'Using the grill / BBQ' },
    { category: 'pool', title: 'Pool rules & instructions' },
    { category: 'trash', title: 'Trash & recycling' },
    { category: 'wifi', title: 'WiFi & smart TV' },
  ]

  return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardContent className="p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <Label className="text-base">House Knowledge Base</Label>
            <p className="text-xs text-muted-foreground mt-1 max-w-xl">
              Property-specific info the AI Concierge will use to answer guests. The AI will <strong>only</strong> use what you write here — if a question isn't covered, it tells the guest to contact you. Add as many topics as you like.
            </p>
          </div>
          <Button size="sm" onClick={() => addItem()} className="rounded-full"><Plus className="h-3.5 w-3.5 mr-1.5" />Add topic</Button>
        </div>

        {items.length === 0 && (
          <div className="rounded-2xl bg-muted/40 p-5">
            <div className="text-sm text-muted-foreground mb-3">Quick start — tap a topic to add a template:</div>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEMPLATES.map((q) => (
                <button key={q.title} onClick={() => addItem(q)}
                  className="text-xs px-3 py-1.5 rounded-full bg-background border hover:bg-accent transition">
                  + {q.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={it.id || i} className="rounded-2xl border bg-card p-4 md:p-5 space-y-3">
              <div className="grid md:grid-cols-[180px_1fr_auto] gap-3">
                <div>
                  <Label className="text-xs">Category</Label>
                  <select
                    value={it.category || 'other'}
                    onChange={(e) => set(items.map((x, idx) => idx === i ? { ...x, category: e.target.value } : x))}
                    className="mt-1 w-full rounded-xl border bg-background h-9 px-3 text-sm"
                  >
                    {KNOWLEDGE_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Title</Label>
                  <Input
                    value={it.title || ''}
                    onChange={(e) => set(items.map((x, idx) => idx === i ? { ...x, title: e.target.value } : x))}
                    placeholder="e.g. Where extra pillows are"
                    className="mt-1 rounded-xl"
                  />
                </div>
                <div className="flex items-end">
                  <Button size="icon" variant="ghost" onClick={() => set(items.filter((_, idx) => idx !== i))} className="rounded-full text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div>
                <Label className="text-xs">Instructions / details</Label>
                <Textarea
                  rows={3}
                  value={it.content || ''}
                  onChange={(e) => set(items.map((x, idx) => idx === i ? { ...x, content: e.target.value } : x))}
                  placeholder="e.g. Extra pillows are in the storage cupboard in the hallway, top shelf."
                  className="mt-1 rounded-xl"
                />
              </div>
            </div>
          ))}
        </div>

        {items.length > 0 && (
          <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/20 border border-violet-200/50 dark:border-violet-500/20 p-4 text-sm flex items-start gap-3">
            <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-300 mt-0.5 shrink-0" />
            <div>
              <strong className="font-medium">{items.length} topic{items.length === 1 ? '' : 's'} loaded.</strong>{' '}
              The AI Concierge will use this knowledge base when answering. If a guest asks about something you haven't covered, the AI will reply: <em>"I don't have that information yet. Please contact the host."</em>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ---------------- Recommendations Tab ---------------- */
function RecsTab({ token, propertyId, property, update }) {
  const { limits, openUpgrade } = usePlan()
  const [activeCat, setActiveCat] = useState('restaurants')
  const [aiOpen, setAiOpen] = useState(false)
  const [aiCat, setAiCat] = useState(null)
  const recs = property.recommendations || {}
  const items = recs[activeCat] || []

  const updateItems = (newItems) => {
    update({ recommendations: { ...recs, [activeCat]: newItems } })
  }

  const maxRecs = limits.maxRecsPerCategory
  const atLimit = items.length >= (maxRecs === Infinity ? Number.MAX_SAFE_INTEGER : maxRecs)

  const onAddClick = () => {
    if (atLimit) {
      openUpgrade(
        `Free plan allows ${maxRecs} recommendations per category. Upgrade to Pro for unlimited picks.`,
        'PRO'
      )
      return
    }
    updateItems([...(items || []), { name: '', description: '', address: '', rating: 4.5, image: '', link: '' }])
  }

  const onAiSuggestClick = () => {
    if (!limits.aiSuggest) {
      openUpgrade('AI suggestions are a Pro feature. Upgrade to auto-fill recommendations from Google Maps with verified ratings & photos.', 'PRO')
      return
    }
    setAiCat(activeCat)
    setAiOpen(true)
  }

  return (
    <div className="space-y-4">
      {/* Category pills */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 -mx-4 px-4">
        {REC_CATEGORIES.map(cat => {
          const Icon = cat.icon
          const count = (recs[cat.key] || []).length
          const active = activeCat === cat.key
          return (
            <button key={cat.key} onClick={() => setActiveCat(cat.key)}
              className={`flex items-center gap-2 whitespace-nowrap px-4 py-2.5 rounded-full text-sm font-medium transition-all ${active ? 'bg-primary text-primary-foreground shadow-md' : 'bg-secondary hover:bg-accent text-foreground'}`}>
              <Icon className="h-4 w-4" />{cat.label}
              {count > 0 && <span className={`text-[11px] px-1.5 rounded-full ${active ? 'bg-primary-foreground/20' : 'bg-foreground/10'}`}>{count}</span>}
            </button>
          )
        })}
      </div>

      <Card className="rounded-3xl border-0 luxe-shadow">
        <CardContent className="p-6 md:p-8">
          <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
            <div>
              <h3 className="font-display text-2xl tracking-tight">{REC_CATEGORIES.find(c => c.key === activeCat)?.label}</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {REC_CATEGORIES.find(c => c.key === activeCat)?.hint}
                {maxRecs !== Infinity && (
                  <span className="ml-2"> · <span className="font-medium">{items.length}/{maxRecs}</span></span>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              {AI_SUGGESTIBLE.includes(activeCat) && (
                <Button size="sm" variant="outline" onClick={onAiSuggestClick} className={`rounded-full ${!limits.aiSuggest ? 'opacity-80' : ''}`}>
                  {limits.aiSuggest ? <Wand2 className="h-3.5 w-3.5 mr-1.5" /> : <Lock className="h-3.5 w-3.5 mr-1.5" />}
                  AI suggest
                </Button>
              )}
              <Button size="sm" onClick={onAddClick} className="rounded-full">
                {atLimit ? <Lock className="h-3.5 w-3.5 mr-1.5" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                Add
              </Button>
            </div>
          </div>

          {atLimit && maxRecs !== Infinity && (
            <div className="mb-4 rounded-2xl border border-violet-200/60 dark:border-violet-500/30 bg-violet-50/60 dark:bg-violet-950/20 px-4 py-3 text-sm flex items-center gap-3">
              <Lock className="h-4 w-4 text-violet-600 dark:text-violet-300 shrink-0" />
              <div className="flex-1">
                You've reached the Free plan limit of {maxRecs} recommendations per category.
              </div>
              <Button size="sm" variant="outline" onClick={() => openUpgrade('', 'PRO')} className="rounded-full">Upgrade</Button>
            </div>
          )}

          {items.length === 0 ? (
            <div className="text-center py-12 rounded-2xl bg-muted/40">
              <div className="h-14 w-14 mx-auto rounded-2xl bg-secondary flex items-center justify-center mb-3">
                <Sparkles className="h-6 w-6 text-muted-foreground" />
              </div>
              <h4 className="font-medium">Empty for now</h4>
              <p className="text-sm text-muted-foreground mt-1">Add picks manually{limits.aiSuggest ? ' or let AI generate them.' : '.'}</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {items.map((it, i) => (
                <RecCardEditor key={i} item={it} token={token} onChange={(patch) => updateItems(items.map((x, idx) => idx === i ? { ...x, ...patch } : x))} onRemove={() => updateItems(items.filter((_, idx) => idx !== i))} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AISuggestDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        token={token}
        propertyId={propertyId}
        property={property}
        category={aiCat}
        existing={(recs[aiCat] || []).map(r => r.name)}
        onAdd={(picks) => {
          const merged = [...(recs[aiCat] || []), ...picks]
          // Cap at plan limit when adding
          const capped = maxRecs === Infinity ? merged : merged.slice(0, maxRecs)
          update({ recommendations: { ...recs, [aiCat]: capped } })
          setAiOpen(false)
          if (capped.length < merged.length) {
            toast.success(`Added ${capped.length - (recs[aiCat] || []).length}; ${merged.length - capped.length} dropped (Free plan limit)`)
          } else {
            toast.success(`Added ${picks.length} ${aiCat}`)
          }
        }}
      />
    </div>
  )
}

function RecCardEditor({ item, onChange, onRemove, token }) {
  const [open, setOpen] = useState(!item.name)
  const rating = parseFloat(item.rating || 4.5)
  return (
    <motion.div layout className="rounded-2xl border bg-card overflow-hidden hover:luxe-shadow transition-shadow">
      <div className="relative">
        <ImageUpload
          value={item.image}
          onChange={(url) => onChange({ image: url })}
          token={token}
          prefix="rec"
          aspectRatio="16/9"
          label="Add photo"
          compact
        />
        {item.image && rating > 0 && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-black/55 backdrop-blur text-white text-xs px-2 py-1 rounded-full pointer-events-none">
            <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{rating.toFixed(1)}
          </div>
        )}
      </div>
      <div className="p-4 space-y-2">
        {open ? (
          <div className="space-y-2">
            <Input value={item.name || ''} onChange={e => onChange({ name: e.target.value })} placeholder="Name" className="rounded-xl font-medium" />
            <Textarea rows={2} value={item.description || ''} onChange={e => onChange({ description: e.target.value })} placeholder="Why guests should go" className="rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <Input value={item.address || ''} onChange={e => onChange({ address: e.target.value })} placeholder="Address" className="rounded-xl" />
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-yellow-500 fill-yellow-500 shrink-0" />
                <Input type="number" step="0.1" min="0" max="5" value={item.rating ?? ''} onChange={e => onChange({ rating: parseFloat(e.target.value) || 0 })} placeholder="4.5" className="rounded-xl" />
              </div>
            </div>
            <Input value={item.link || ''} onChange={e => onChange({ link: e.target.value })} placeholder="Website link (optional)" className="rounded-xl text-xs" />
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setOpen(false)} className="rounded-full flex-1">Done</Button>
              <Button size="sm" variant="ghost" onClick={onRemove} className="rounded-full text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        ) : (
          <div onClick={() => setOpen(true)} className="cursor-pointer">
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold">{item.name || 'Untitled'}</div>
              {!item.image && rating > 0 && (
                <div className="flex items-center gap-1 text-xs">
                  <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{rating.toFixed(1)}
                </div>
              )}
            </div>
            {item.description && <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{item.description}</p>}
            {item.address && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((item.name || '') + ' ' + item.address)}`} target="_blank" rel="noopener" onClick={e => e.stopPropagation()} className="text-xs text-muted-foreground flex items-center gap-1 mt-2 hover:underline">
                <MapPin className="h-3 w-3" />{item.address}
              </a>
            )}
          </div>
        )}
      </div>
    </motion.div>
  )
}

function AISuggestDialog({ open, onClose, token, propertyId, property, category, existing, onAdd }) {
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(new Set())
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!open) { setItems([]); setSelected(new Set()); setErrorMsg(''); return }
    setLoading(true)
    setErrorMsg('')
    // Send current (possibly unsaved) location override
    const locationOverride = {
      address: property?.location?.address || '',
      city: property?.location?.city || '',
      country: property?.location?.country || '',
    }
    console.log('[AI Suggest] requesting', { category, location: locationOverride, existing: existing.length })
    api(`properties/${propertyId}/ai-suggest`, {
      method: 'POST',
      token,
      body: { category, count: 6, location: locationOverride },
      timeout: 120000,
    })
      .then(({ suggestions, debug }) => {
        console.log('[AI Suggest] received', suggestions?.length, 'items', debug)
        setItems(suggestions || [])
        setSelected(new Set((suggestions || []).map((_, i) => i)))
        if (!suggestions || suggestions.length === 0) {
          setErrorMsg('AI returned no suggestions for this location. Try a more specific city.')
        }
      })
      .catch(e => {
        console.error('[AI Suggest] error:', e)
        setErrorMsg(e.message || 'Could not reach AI service')
        toast.error(e.message)
      })
      .finally(() => setLoading(false))
  }, [open])

  const toggle = (i) => {
    const next = new Set(selected)
    next.has(i) ? next.delete(i) : next.add(i)
    setSelected(next)
  }

  const apply = () => {
    const picks = items.filter((_, i) => selected.has(i)).map(it => ({
      name: it.name,
      description: it.description,
      address: it.address,
      rating: it.rating,
      link: it.websiteUrl || '',
      image: it.imageUrl || '',
    }))
    onAdd(picks)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl rounded-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl flex items-center gap-2"><Wand2 className="h-5 w-5" />Smart suggestions</DialogTitle>
          <DialogDescription>Verified {category} from Google Maps with real ratings and photos.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          {loading ? (
            <div className="py-12 text-center text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />Thinking up the best spots near {[property?.location?.city, property?.location?.country].filter(Boolean).join(', ') || 'your property'}…
              <div className="text-xs mt-2">This can take 20-40 seconds with GPT-5.</div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <div className="h-12 w-12 mx-auto rounded-2xl bg-muted flex items-center justify-center mb-3">
                <Sparkles className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto">{errorMsg || 'No suggestions returned.'}</p>
              <p className="text-xs text-muted-foreground mt-2">Make sure you've entered the city and country in the Overview tab.</p>
            </div>
          ) : (
            items.map((it, i) => (
              <button key={i} onClick={() => toggle(i)} className={`w-full text-left p-4 rounded-2xl border-2 transition ${selected.has(i) ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-foreground/20'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-semibold">{it.name}</div>
                      {it.rating > 0 && (
                        <div className="flex items-center gap-0.5 text-xs">
                          <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                          <span className="font-medium">{Number(it.rating).toFixed(1)}</span>
                          {it.userRatingCount > 0 && (
                            <span className="text-muted-foreground">· {it.userRatingCount.toLocaleString()} reviews</span>
                          )}
                        </div>
                      )}
                      {it.websiteUrl && (
                        <a href={it.websiteUrl} target="_blank" rel="noopener" onClick={e => e.stopPropagation()} className="text-xs text-muted-foreground hover:underline flex items-center gap-0.5"><ExternalLink className="h-3 w-3" />site</a>
                      )}
                    </div>
                    {it.description && <p className="text-sm text-muted-foreground mt-1">{it.description}</p>}
                    {it.address && <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1"><MapPin className="h-3 w-3" />{it.address}</p>}
                  </div>
                  {it.imageUrl && (
                    <img src={it.imageUrl} alt="" className="h-20 w-20 rounded-xl object-cover shrink-0" />
                  )}
                  <div className={`h-6 w-6 rounded-full border-2 flex items-center justify-center shrink-0 ${selected.has(i) ? 'bg-primary border-primary' : 'border-border'}`}>
                    {selected.has(i) && <svg className="h-3 w-3 text-primary-foreground" viewBox="0 0 12 12"><path fill="currentColor" d="M4.5 8.5L2 6l-1 1 3.5 3.5L11 4 10 3z" /></svg>}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
        {items.length > 0 && (
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose} className="rounded-full">Cancel</Button>
            <Button onClick={apply} disabled={selected.size === 0} className="rounded-full">Add {selected.size} {selected.size === 1 ? 'pick' : 'picks'}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- Photos Editor ---------------- */
function PhotosEditor({ photos, onChange }) {
  const { limits, openUpgrade } = usePlan()
  const [url, setUrl] = useState('')
  const fileRef = useRef()

  const maxPhotos = limits.maxPhotosPerProperty
  const atLimit = (photos?.length || 0) >= (maxPhotos === Infinity ? Number.MAX_SAFE_INTEGER : maxPhotos)

  const addUrl = () => {
    if (!url.trim()) return
    if (atLimit) {
      openUpgrade(
        `Free plan allows ${maxPhotos} photos per property. Upgrade to Pro for unlimited photos.`,
        'PRO'
      )
      return
    }
    onChange([...(photos || []), url.trim()])
    setUrl('')
  }

  const handleFile = (file) => {
    if (!file) return
    if (atLimit) {
      openUpgrade(
        `Free plan allows ${maxPhotos} photos per property. Upgrade to Pro for unlimited photos.`,
        'PRO'
      )
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const img = new window.Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const max = 1600
        const ratio = Math.min(max / img.width, max / img.height, 1)
        canvas.width = img.width * ratio
        canvas.height = img.height * ratio
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const data = canvas.toDataURL('image/jpeg', 0.82)
        onChange([...(photos || []), data])
        toast.success('Photo added')
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  const movePhoto = (idx, dir) => {
    const newIdx = idx + dir
    if (newIdx < 0 || newIdx >= photos.length) return
    const next = [...photos]
    const [m] = next.splice(idx, 1)
    next.splice(newIdx, 0, m)
    onChange(next)
  }

  return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardContent className="p-6 md:p-8 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <Label className="text-base">Photos</Label>
            <p className="text-xs text-muted-foreground">
              First photo becomes the hero image
              {maxPhotos !== Infinity && (
                <span className="ml-2"> · <span className="font-medium">{(photos || []).length}/{maxPhotos}</span></span>
              )}
            </p>
          </div>
          {atLimit && maxPhotos !== Infinity && (
            <Button size="sm" variant="outline" onClick={() => openUpgrade('', 'PRO')} className="rounded-full">
              <Lock className="h-3.5 w-3.5 mr-1.5" />Upgrade for unlimited
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {(photos || []).map((src, i) => (
            <motion.div layout key={i} className="relative group rounded-2xl overflow-hidden aspect-square bg-muted">
              <img src={src} className="h-full w-full object-cover" alt="" />
              {i === 0 && <div className="absolute top-2 left-2 bg-foreground text-background text-[10px] font-medium px-2 py-0.5 rounded-full">Hero</div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2 gap-1">
                <button onClick={() => movePhoto(i, -1)} disabled={i === 0} className="bg-white/20 backdrop-blur rounded-full p-1.5 text-white disabled:opacity-30"><ArrowLeft className="h-3 w-3" /></button>
                <button onClick={() => movePhoto(i, 1)} disabled={i === photos.length - 1} className="bg-white/20 backdrop-blur rounded-full p-1.5 text-white disabled:opacity-30"><ArrowRight className="h-3 w-3" /></button>
                <button onClick={() => onChange(photos.filter((_, idx) => idx !== i))} className="ml-auto bg-white/20 backdrop-blur rounded-full p-1.5 text-white"><Trash2 className="h-3 w-3" /></button>
              </div>
            </motion.div>
          ))}
          <button
            onClick={() => atLimit ? openUpgrade(`Free plan allows ${maxPhotos} photos per property. Upgrade to Pro for unlimited photos.`, 'PRO') : fileRef.current?.click()}
            className={`aspect-square rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-muted-foreground hover:bg-accent transition ${atLimit ? 'opacity-70' : ''}`}
          >
            {atLimit ? <Lock className="h-6 w-6 mb-1" /> : <Plus className="h-6 w-6 mb-1" />}
            <span className="text-xs">{atLimit ? 'Upgrade for more' : 'Upload photo'}</span>
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
        <Separator />
        <div className="flex gap-2">
          <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="…or paste an image URL" className="rounded-xl" />
          <Button onClick={addUrl} variant="outline" className="rounded-full">Add</Button>
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------------- Generic List Editor ---------------- */
function ListEditor({ title, items, onChange, fields }) {
  const add = () => onChange([...(items || []), Object.fromEntries(fields.map(f => [f.key, '']))])
  const update = (i, patch) => onChange(items.map((it, idx) => idx === i ? { ...it, ...patch } : it))
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i))

  return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="font-display text-xl">{title}</CardTitle>
        <Button size="sm" variant="outline" onClick={add} className="rounded-full"><Plus className="h-3.5 w-3.5 mr-1.5" />Add</Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {(items || []).length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}
        <AnimatePresence>
          {(items || []).map((it, i) => (
            <motion.div layout key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="grid gap-2 p-4 rounded-2xl bg-muted/40 relative">
              <button onClick={() => remove(i)} className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
              {fields.map(f => (
                <div key={f.key} className="space-y-1">
                  <Label className="text-xs">{f.label}</Label>
                  {f.textarea
                    ? <Textarea rows={2} value={it[f.key] || ''} onChange={e => update(i, { [f.key]: e.target.value })} placeholder={f.placeholder} className="rounded-xl" />
                    : <Input value={it[f.key] || ''} onChange={e => update(i, { [f.key]: e.target.value })} placeholder={f.placeholder} className="rounded-xl" />}
                </div>
              ))}
            </motion.div>
          ))}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

/* ---------------- Locked feature card (used inside editor for FREE users) ---------------- */
function LockedFeatureCard({ title, description, onUpgrade, icon: Icon = Lock }) {
  return (
    <Card className="rounded-3xl border-0 luxe-shadow overflow-hidden relative">
      <div className="absolute -top-12 -right-12 h-48 w-48 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 opacity-20 blur-3xl" />
      <CardContent className="p-10 md:p-14 text-center relative">
        <div className="h-16 w-16 mx-auto rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center mb-5 shadow-lg">
          <Icon className="h-7 w-7 text-white" />
        </div>
        <Badge className="rounded-full bg-foreground text-background mb-3">Pro feature</Badge>
        <h3 className="font-display text-3xl font-semibold tracking-tight">{title} is locked</h3>
        <p className="text-muted-foreground max-w-md mx-auto mt-3">{description}</p>
        <Button
          onClick={onUpgrade}
          size="lg"
          className="mt-6 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-95 text-white border-0"
        >
          <Sparkles className="h-4 w-4 mr-2" />Upgrade to Pro
        </Button>
      </CardContent>
    </Card>
  )
}

/* ---------------- Premium Analytics ---------------- */
function AnalyticsView({ data }) {
  if (!data) return (
    <Card className="rounded-3xl border-0 luxe-shadow">
      <CardContent className="p-12 text-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />Loading insights…
      </CardContent>
    </Card>
  )
  const counts = data.counts || {}
  const last7 = data.last7Days || {}
  const max = Math.max(1, ...Object.values(last7))
  const stats = [
    { label: 'QR scans', value: counts.scan || 0, icon: QrCode, gradient: 'from-blue-500 to-cyan-400' },
    { label: 'AI questions', value: counts.concierge_query || 0, icon: Sparkles, gradient: 'from-violet-500 to-fuchsia-400' },
    { label: 'WiFi copies', value: counts.wifi_copy || 0, icon: Wifi, gradient: 'from-emerald-500 to-teal-400' },
    { label: 'Total events', value: data.totalEvents || 0, icon: BarChart3, gradient: 'from-orange-500 to-amber-400' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stats.map((s, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="rounded-2xl border-0 luxe-shadow overflow-hidden relative">
              <div className={`absolute -top-8 -right-8 h-24 w-24 rounded-full bg-gradient-to-br ${s.gradient} opacity-20 blur-2xl`} />
              <CardContent className="p-5 relative">
                <div className={`h-9 w-9 rounded-xl bg-gradient-to-br ${s.gradient} flex items-center justify-center text-white shadow-md mb-3`}>
                  <s.icon className="h-4 w-4" />
                </div>
                <div className="font-display text-3xl font-semibold">{s.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="rounded-3xl border-0 luxe-shadow">
        <CardHeader>
          <CardTitle className="font-display text-xl">Scans, last 7 days</CardTitle>
          <CardDescription>How many guests opened the digital concierge each day</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-2 h-44">
            {Object.entries(last7).map(([day, v], i) => (
              <motion.div key={day} initial={{ height: 0 }} animate={{ height: 'auto' }} transition={{ delay: i * 0.06 }} className="flex-1 flex flex-col items-center gap-2">
                <div className="text-xs font-medium">{v}</div>
                <div className="w-full bg-gradient-to-t from-primary/80 to-primary/40 rounded-t-lg transition-all min-h-[4px]" style={{ height: `${(v / max) * 100}%` }} />
                <div className="text-[10px] text-muted-foreground">{day.slice(5)}</div>
              </motion.div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-0 luxe-shadow">
        <CardHeader>
          <CardTitle className="font-display text-xl flex items-center gap-2"><Sparkles className="h-4 w-4" />Top guest questions</CardTitle>
          <CardDescription>Recent things guests asked your AI concierge</CardDescription>
        </CardHeader>
        <CardContent>
          {(data.topQuestions || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No AI conversations yet. Once guests start chatting, you'll see what they ask here.</p>
          ) : (
            <div className="space-y-2">
              {data.topQuestions.map((q, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-2xl bg-muted/40">
                  <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-xs font-semibold shrink-0">{i + 1}</div>
                  <div className="min-w-0">
                    <p className="text-sm">{q.q}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{new Date(q.at).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ---------------- Full Phone Preview Modal ---------------- */
function FullPreviewDialog({ open, onClose, url, key2 }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md p-0 rounded-3xl overflow-hidden bg-transparent border-0 shadow-none">
        <DialogTitle className="sr-only">Guest preview</DialogTitle>
        <div className="flex items-center justify-center p-6">
          <div className="phone-frame">
            <div className="phone-screen">
              <iframe key={key2} src={url} className="w-full h-full border-0" title="Preview" />
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- AI Concierge Test (Host) ---------------- */
function AITestSheet({ open, onClose, propertyId, propertyName }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const sessionId = useMemo(() => `host-test-${propertyId}-${Date.now()}`, [propertyId, open])
  const ref = useRef()

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{ role: 'assistant', content: `Hi — I'm the AI concierge for ${propertyName}. Ask me anything you'd expect a guest to ask.` }])
    }
  }, [open])

  useEffect(() => { setTimeout(() => ref.current?.scrollTo({ top: 9e9, behavior: 'smooth' }), 50) }, [messages, loading])

  const send = async () => {
    if (!input.trim() || loading) return
    const u = input.trim(); setInput(''); setLoading(true)
    setMessages(m => [...m, { role: 'user', content: u }])
    try {
      const { answer } = await api(`public/properties/${propertyId}/concierge`, { method: 'POST', body: { sessionId, message: u } })
      setMessages(m => [...m, { role: 'assistant', content: answer }])
    } catch { setMessages(m => [...m, { role: 'assistant', content: 'AI is offline.' }]) }
    finally { setLoading(false) }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="px-5 pt-5 pb-3 text-left border-b">
          <SheetTitle className="flex items-center gap-2 font-display"><Sparkles className="h-4 w-4" />Test your AI concierge</SheetTitle>
          <p className="text-xs text-muted-foreground">This is exactly what your guests will experience.</p>
        </SheetHeader>
        <div ref={ref} className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>{m.content}</div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl px-4 py-2.5">
                <span className="inline-flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground/50 animate-bounce" style={{ animationDelay: '240ms' }} />
                </span>
              </div>
            </div>
          )}
        </div>
        <div className="border-t p-3 flex gap-2">
          <Input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Ask as a guest…" disabled={loading} className="rounded-full" />
          <Button onClick={send} disabled={loading || !input.trim()} size="icon" className="rounded-full"><Send className="h-4 w-4" /></Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/* ---------------- Root App ---------------- */
function App() {
  const auth = useAuth()
  const [authMode, setAuthMode] = useState(null)
  const [betaState, setBetaState] = useState({ open: false, plan: 'PRO', source: 'unknown' })

  const openBeta = (plan = 'PRO', source = 'unknown') => setBetaState({ open: true, plan, source })
  const closeBeta = () => setBetaState(s => ({ ...s, open: false }))

  if (auth.loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )

  if (auth.user) return <Dashboard user={auth.user} token={auth.token} onLogout={auth.logout} />

  return (
    <>
      <Landing onAuth={(m) => setAuthMode(m)} openBeta={openBeta} />
      <AuthDialog
        open={!!authMode}
        mode={authMode}
        onClose={() => setAuthMode(null)}
        onSuccess={(t, u) => { auth.login(t, u); setAuthMode(null) }}
        openBeta={openBeta}
      />
      <BetaRequestModal
        open={betaState.open}
        onClose={closeBeta}
        plan={betaState.plan}
        source={betaState.source}
      />
    </>
  )
}

export default App
