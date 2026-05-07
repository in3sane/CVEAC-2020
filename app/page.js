'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import QRCode from 'react-qr-code'
import {
  Compass, Wifi, KeyRound, Sparkles, MapPin, QrCode, Plus, LogOut, Moon, Sun,
  Image as ImageIcon, Trash2, ExternalLink, Copy, Edit3, ChevronRight, ArrowRight,
  Languages, BarChart3, Globe2, Building2, Star, ShieldCheck, Mail, Eye, Settings, X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import api from '@/lib/api'

const HERO_IMAGES = [
  'https://images.pexels.com/photos/31817160/pexels-photo-31817160.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.unsplash.com/photo-1613977257365-aaae5a9817ff?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1ODR8MHwxfHNlYXJjaHwzfHxsdXh1cnklMjB2aWxsYXxlbnwwfHx8fDE3NzgxNDcxMDN8MA&ixlib=rb-4.1.0&q=85',
  'https://images.pexels.com/photos/29453302/pexels-photo-29453302.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  'https://images.unsplash.com/photo-1721369483526-62f48a00b949?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1MDV8MHwxfHNlYXJjaHw0fHxiZWFjaCUyMGhvdXNlfGVufDB8fHx8MTc3ODE0NzEwM3ww&ixlib=rb-4.1.0&q=85',
]

const REC_CATEGORIES = [
  { key: 'restaurants', label: 'Restaurants', icon: '🍽️' },
  { key: 'beaches', label: 'Beaches', icon: '🏖️' },
  { key: 'bars', label: 'Bars', icon: '🍸' },
  { key: 'attractions', label: 'Attractions', icon: '🎡' },
  { key: 'activities', label: 'Activities', icon: '🚴' },
  { key: 'shops', label: 'Shops', icon: '🛍️' },
  { key: 'nightlife', label: 'Nightlife', icon: '🎶' },
  { key: 'hiddenGems', label: 'Hidden Gems', icon: '💎' },
]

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

  const login = (t, u) => {
    localStorage.setItem('sp-token', t)
    setToken(t); setUser(u)
  }
  const logout = () => {
    localStorage.removeItem('sp-token')
    setToken(null); setUser(null)
  }
  return { user, token, loading, login, logout }
}

function ThemeToggle() {
  const [dark, setDark] = useState(false)
  useEffect(() => { setDark(document.documentElement.classList.contains('dark')) }, [])
  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('sp-theme', next ? 'dark' : 'light')
  }
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label="toggle theme">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  )
}

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-white dark:to-zinc-300 flex items-center justify-center">
        <Compass className="h-4 w-4 text-white dark:text-zinc-900" />
      </div>
      <span className="font-semibold tracking-tight text-lg">StayPilot</span>
    </div>
  )
}

/* ---------------- Landing ---------------- */
function Landing({ onAuth }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="container flex items-center justify-between py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Button variant="ghost" onClick={() => onAuth('login')}>Sign in</Button>
          <Button onClick={() => onAuth('register')}>Get started</Button>
        </nav>
      </header>

      <section className="container grid lg:grid-cols-2 gap-10 lg:gap-16 pt-10 lg:pt-20 pb-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="flex flex-col justify-center">
          <Badge variant="secondary" className="w-fit mb-5 rounded-full px-3 py-1">
            <Sparkles className="h-3 w-3 mr-1" /> AI concierge for every stay
          </Badge>
          <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
            The paper guidebook is dead.
            <br />
            <span className="text-muted-foreground">Replace it with something guests love.</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-xl">
            StayPilot turns every property into a beautiful, AI-powered guest experience. One QR code, zero apps to install, instant answers in any language.
          </p>
          <div className="mt-8 flex gap-3">
            <Button size="lg" onClick={() => onAuth('register')} className="rounded-full">
              Start free <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" className="rounded-full" onClick={() => onAuth('login')}>
              Host sign in
            </Button>
          </div>
          <div className="mt-10 grid grid-cols-3 gap-6 text-sm text-muted-foreground max-w-md">
            <div><div className="font-semibold text-foreground text-2xl">3 min</div>setup</div>
            <div><div className="font-semibold text-foreground text-2xl">1 QR</div>per property</div>
            <div><div className="font-semibold text-foreground text-2xl">∞</div>guest happiness</div>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }} className="relative">
          <div className="grid grid-cols-2 gap-3">
            {HERO_IMAGES.map((src, i) => (
              <div key={i} className={`overflow-hidden rounded-3xl ${i === 0 ? 'col-span-2 aspect-[16/9]' : 'aspect-square'}`}>
                <img src={src} alt="" className="h-full w-full object-cover hover:scale-105 transition-transform duration-700" />
              </div>
            ))}
          </div>
          <div className="absolute -bottom-6 -left-6 bg-card border rounded-2xl shadow-xl p-4 w-64 hidden md:block">
            <div className="flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4" /> AI concierge</div>
            <p className="text-xs text-muted-foreground mt-1">"What's the WiFi password and where can I get great pasta tonight?"</p>
          </div>
        </motion.div>
      </section>

      <section className="container py-16 grid md:grid-cols-3 gap-6">
        {[
          { icon: Building2, title: 'Multi-property', desc: 'Manage every villa, apartment and home from one elegant dashboard.' },
          { icon: QrCode, title: 'Dynamic QR', desc: 'A unique QR per property. Edit content anytime — guests always see the latest.' },
          { icon: Sparkles, title: 'AI concierge', desc: 'GPT-5 trained on your property + recommendations. Available 24/7 to your guests.' },
          { icon: Languages, title: 'Multilingual', desc: 'Replies in your guest\'s language automatically.' },
          { icon: BarChart3, title: 'Analytics', desc: 'Know how many guests scanned, asked questions, copied WiFi.' },
          { icon: ShieldCheck, title: 'No app needed', desc: 'Pure mobile web. Save to home screen for an app-like feel.' },
        ].map((f, i) => (
          <Card key={i} className="border-border/60">
            <CardHeader>
              <f.icon className="h-5 w-5 mb-2" />
              <CardTitle className="text-base">{f.title}</CardTitle>
              <CardDescription>{f.desc}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>

      <footer className="container py-12 flex items-center justify-between text-sm text-muted-foreground border-t">
        <Logo />
        <p>© {new Date().getFullYear()} StayPilot — built with love for hosts.</p>
      </footer>
    </div>
  )
}

/* ---------------- Auth Modal ---------------- */
function AuthDialog({ open, mode, onClose, onSuccess }) {
  const [tab, setTab] = useState(mode || 'login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { setTab(mode || 'login') }, [mode, open])

  const submit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const path = tab === 'login' ? 'auth/login' : 'auth/register'
      const body = tab === 'login' ? { email, password } : { email, password, name }
      const { token, user } = await api(path, { method: 'POST', body })
      onSuccess(token, user)
      toast.success(tab === 'login' ? 'Welcome back!' : 'Account created!')
    } catch (e) {
      toast.error(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tab === 'login' ? 'Welcome back' : 'Create your host account'}</DialogTitle>
          <DialogDescription>
            {tab === 'login' ? 'Sign in to manage your properties.' : 'Join StayPilot in seconds. No credit card required.'}
          </DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab} className="mt-2">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="login">Sign in</TabsTrigger>
            <TabsTrigger value="register">Sign up</TabsTrigger>
          </TabsList>
        </Tabs>
        <form onSubmit={submit} className="space-y-3 mt-4">
          {tab === 'register' && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Sofia" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@host.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters" />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Please wait…' : (tab === 'login' ? 'Sign in' : 'Create account')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- Dashboard ---------------- */
function Dashboard({ user, token, onLogout }) {
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(null) // property object
  const [view, setView] = useState('list') // list | analytics

  const refresh = async () => {
    setLoading(true)
    try {
      const { properties } = await api('properties', { token })
      setProperties(properties || [])
    } catch (e) { toast.error(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])

  const createProperty = async (name) => {
    try {
      const { property } = await api('properties', { method: 'POST', token, body: { name } })
      setProperties(p => [property, ...p])
      setEditing(property)
      setCreating(false)
      toast.success('Property created')
    } catch (e) { toast.error(e.message) }
  }

  if (editing) {
    return <PropertyEditor token={token} propertyId={editing.id} onBack={() => { setEditing(null); refresh() }} />
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 z-30 bg-background/80 backdrop-blur">
        <div className="container flex items-center justify-between py-3">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={onLogout}><LogOut className="h-4 w-4 mr-1" />Sign out</Button>
          </div>
        </div>
      </header>

      <div className="container py-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Hi {user?.name?.split(' ')[0] || 'there'} 👋</h1>
            <p className="text-muted-foreground mt-1">Manage your properties and the guest experience.</p>
          </div>
          <div className="flex gap-2">
            <Button variant={view === 'list' ? 'default' : 'outline'} onClick={() => setView('list')}><Building2 className="h-4 w-4 mr-2" />Properties</Button>
            <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4 mr-2" />New property</Button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3].map(i => <div key={i} className="aspect-[4/3] rounded-2xl bg-muted animate-pulse" />)}
          </div>
        ) : properties.length === 0 ? (
          <Card className="p-12 text-center border-dashed">
            <CardHeader className="items-center">
              <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                <Building2 className="h-8 w-8 text-muted-foreground" />
              </div>
              <CardTitle>No properties yet</CardTitle>
              <CardDescription>Create your first property and get a QR code in seconds.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4 mr-2" />Create your first property</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {properties.map(p => <PropertyCard key={p.id} property={p} onEdit={() => setEditing(p)} token={token} onChange={refresh} />)}
          </div>
        )}
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a new property</DialogTitle>
            <DialogDescription>Give it a name. You can fill in everything else next.</DialogDescription>
          </DialogHeader>
          <NewPropertyForm onCreate={createProperty} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function NewPropertyForm({ onCreate }) {
  const [name, setName] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onCreate(name.trim()) }} className="space-y-3">
      <div className="space-y-1.5">
        <Label>Property name</Label>
        <Input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Seaside Villa Marbella" required />
      </div>
      <Button type="submit" className="w-full">Create</Button>
    </form>
  )
}

function PropertyCard({ property, onEdit, token, onChange }) {
  const [showQR, setShowQR] = useState(false)
  const photo = property.photos?.[0]
  const guestUrl = typeof window !== 'undefined' ? `${window.location.origin}/g/${property.id}` : ''

  const remove = async () => {
    if (!confirm('Delete this property? This cannot be undone.')) return
    try { await api(`properties/${property.id}`, { method: 'DELETE', token }); toast.success('Deleted'); onChange() }
    catch (e) { toast.error(e.message) }
  }

  return (
    <Card className="overflow-hidden group">
      <div className="aspect-[4/3] bg-muted relative overflow-hidden">
        {photo ? (
          <img src={photo} alt={property.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <ImageIcon className="h-10 w-10" />
          </div>
        )}
        <div className="absolute top-3 right-3 flex gap-1.5">
          <Button size="icon" variant="secondary" className="h-9 w-9 rounded-full shadow" onClick={() => setShowQR(true)}><QrCode className="h-4 w-4" /></Button>
        </div>
      </div>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold truncate">{property.name}</h3>
            <p className="text-sm text-muted-foreground truncate">{property.location?.city || 'Add location'}</p>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <Button size="sm" variant="outline" onClick={onEdit} className="flex-1"><Edit3 className="h-3.5 w-3.5 mr-1.5" />Edit</Button>
          <Button size="sm" variant="outline" onClick={() => window.open(`/g/${property.id}`, '_blank')}><Eye className="h-3.5 w-3.5 mr-1.5" />Preview</Button>
          <Button size="sm" variant="ghost" onClick={remove}><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
      </CardContent>
      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Guest QR code</DialogTitle>
            <DialogDescription>Print and place inside the property.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="bg-white p-6 rounded-2xl">
              <QRCode value={guestUrl} size={200} />
            </div>
            <div className="w-full">
              <Label className="text-xs">Guest link</Label>
              <div className="flex gap-2 mt-1">
                <Input readOnly value={guestUrl} className="text-xs" />
                <Button size="icon" variant="outline" onClick={() => { navigator.clipboard.writeText(guestUrl); toast.success('Copied!') }}><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="flex gap-2 w-full">
              <Button variant="outline" className="flex-1" onClick={() => window.open(guestUrl, '_blank')}><ExternalLink className="h-4 w-4 mr-2" />Open</Button>
              <Button className="flex-1" onClick={() => printQR(guestUrl, property.name)}><QrCode className="h-4 w-4 mr-2" />Print</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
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
function PropertyEditor({ token, propertyId, onBack }) {
  const [property, setProperty] = useState(null)
  const [tab, setTab] = useState('overview')
  const [saving, setSaving] = useState(false)
  const [analytics, setAnalytics] = useState(null)

  useEffect(() => {
    api(`properties/${propertyId}`, { token })
      .then(({ property }) => setProperty(property))
      .catch(e => toast.error(e.message))
  }, [propertyId])

  useEffect(() => {
    if (tab === 'analytics' && propertyId) {
      api(`analytics/${propertyId}`, { token }).then(setAnalytics).catch(() => {})
    }
  }, [tab, propertyId])

  const update = (patch) => setProperty(p => ({ ...p, ...patch }))

  const save = async () => {
    setSaving(true)
    try {
      await api(`properties/${propertyId}`, { method: 'PUT', token, body: property })
      toast.success('Saved')
    } catch (e) { toast.error(e.message) }
    finally { setSaving(false) }
  }

  if (!property) return <div className="min-h-screen flex items-center justify-center">Loading…</div>

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b sticky top-0 z-30 bg-background/80 backdrop-blur">
        <div className="container flex items-center justify-between py-3 gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="sm" onClick={onBack}>← Back</Button>
            <Logo />
            <Separator orientation="vertical" className="h-6 hidden md:block" />
            <span className="font-medium truncate hidden md:inline">{property.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => window.open(`/g/${property.id}`, '_blank')}><Eye className="h-4 w-4 mr-1.5" />Preview</Button>
            <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
          </div>
        </div>
      </header>

      <div className="container py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex flex-wrap gap-1 h-auto bg-transparent p-0 mb-6">
            {[
              ['overview','Overview'],['photos','Photos'],['stay','Stay info'],
              ['rules','Rules & parking'],['recs','Recommendations'],
              ['faq','FAQ & contacts'],['analytics','Analytics'],
            ].map(([k, l]) => (
              <TabsTrigger key={k} value={k} className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-full px-4">{l}</TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <Card><CardContent className="p-6 space-y-4">
              <div className="space-y-1.5"><Label>Property name</Label><Input value={property.name} onChange={e => update({ name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Description</Label><Textarea rows={4} value={property.description} onChange={e => update({ description: e.target.value })} placeholder="Cozy 2BR villa with sea view…" /></div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5"><Label>Address</Label><Input value={property.location?.address || ''} onChange={e => update({ location: { ...property.location, address: e.target.value } })} /></div>
                <div className="space-y-1.5"><Label>City</Label><Input value={property.location?.city || ''} onChange={e => update({ location: { ...property.location, city: e.target.value } })} /></div>
                <div className="space-y-1.5"><Label>Country</Label><Input value={property.location?.country || ''} onChange={e => update({ location: { ...property.location, country: e.target.value } })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Latitude</Label><Input type="number" step="any" value={property.location?.lat ?? ''} onChange={e => update({ location: { ...property.location, lat: e.target.value ? parseFloat(e.target.value) : null } })} /></div>
                  <div className="space-y-1.5"><Label>Longitude</Label><Input type="number" step="any" value={property.location?.lng ?? ''} onChange={e => update({ location: { ...property.location, lng: e.target.value ? parseFloat(e.target.value) : null } })} /></div>
                </div>
              </div>
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="photos">
            <PhotosEditor photos={property.photos || []} onChange={(photos) => update({ photos })} />
          </TabsContent>

          <TabsContent value="stay" className="space-y-4">
            <Card><CardContent className="p-6 space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5"><Label>WiFi network (SSID)</Label><Input value={property.wifi?.ssid || ''} onChange={e => update({ wifi: { ...property.wifi, ssid: e.target.value } })} /></div>
                <div className="space-y-1.5"><Label>WiFi password</Label><Input value={property.wifi?.password || ''} onChange={e => update({ wifi: { ...property.wifi, password: e.target.value } })} /></div>
              </div>
              <div className="space-y-1.5"><Label>Check-in instructions</Label><Textarea rows={4} value={property.checkIn} onChange={e => update({ checkIn: e.target.value })} placeholder="Arrive after 3pm. Lockbox code 1234 to the right of the front door." /></div>
              <div className="space-y-1.5"><Label>Check-out instructions</Label><Textarea rows={4} value={property.checkOut} onChange={e => update({ checkOut: e.target.value })} placeholder="Leave keys in the lockbox by 11am." /></div>
            </CardContent></Card>
            <ListEditor title="Appliance instructions" items={property.appliances || []} onChange={(appliances) => update({ appliances })}
              fields={[{key:'title',label:'Appliance',placeholder:'Coffee machine'},{key:'instructions',label:'How to use',placeholder:'Add water, press the green button…',textarea:true}]} />
          </TabsContent>

          <TabsContent value="rules" className="space-y-4">
            <Card><CardContent className="p-6 space-y-4">
              <div className="space-y-1.5"><Label>House rules</Label><Textarea rows={4} value={property.houseRules} onChange={e => update({ houseRules: e.target.value })} placeholder="No smoking, no parties, quiet hours after 10pm." /></div>
              <div className="space-y-1.5"><Label>Parking instructions</Label><Textarea rows={4} value={property.parking} onChange={e => update({ parking: e.target.value })} placeholder="Free parking in front of the house. Spot #4." /></div>
            </CardContent></Card>
          </TabsContent>

          <TabsContent value="recs" className="space-y-4">
            {REC_CATEGORIES.map(cat => (
              <ListEditor key={cat.key}
                title={`${cat.icon} ${cat.label}`}
                items={property.recommendations?.[cat.key] || []}
                onChange={(items) => update({ recommendations: { ...property.recommendations, [cat.key]: items } })}
                fields={[
                  { key:'name', label:'Name', placeholder:'La Trattoria' },
                  { key:'description', label:'Why guests should go', placeholder:'Best handmade pasta in town', textarea:true },
                  { key:'address', label:'Address (optional)', placeholder:'Via Roma 12' },
                  { key:'link', label:'Link (optional)', placeholder:'https://…' },
                ]} />
            ))}
          </TabsContent>

          <TabsContent value="faq" className="space-y-4">
            <ListEditor title="FAQ" items={property.faq || []} onChange={(faq) => update({ faq })}
              fields={[{key:'q',label:'Question',placeholder:'Is there an iron?'},{key:'a',label:'Answer',placeholder:'Yes, in the closet under the stairs.',textarea:true}]} />
            <ListEditor title="Emergency contacts" items={property.emergencyContacts || []} onChange={(emergencyContacts) => update({ emergencyContacts })}
              fields={[{key:'name',label:'Label',placeholder:'Host (24/7)'},{key:'phone',label:'Phone',placeholder:'+34 600 000 000'}]} />
          </TabsContent>

          <TabsContent value="analytics" className="space-y-4">
            <AnalyticsView data={analytics} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

/* ---------------- Photos Editor (URL or base64 upload) ---------------- */
function PhotosEditor({ photos, onChange }) {
  const [url, setUrl] = useState('')
  const fileRef = useRef()

  const addUrl = () => {
    if (!url.trim()) return
    onChange([...(photos || []), url.trim()])
    setUrl('')
  }

  const handleFile = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      // resize to keep payload small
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

  return (
    <Card><CardContent className="p-6 space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {(photos || []).map((src, i) => (
          <div key={i} className="relative group rounded-xl overflow-hidden aspect-square bg-muted">
            <img src={src} className="h-full w-full object-cover" alt="" />
            <button onClick={() => onChange(photos.filter((_, idx) => idx !== i))} className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button onClick={() => fileRef.current?.click()} className="aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-muted-foreground hover:bg-accent transition">
          <Plus className="h-6 w-6 mb-1" />
          <span className="text-xs">Upload photo</span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      <Separator />
      <div className="flex gap-2">
        <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="…or paste an image URL" />
        <Button onClick={addUrl} variant="outline">Add</Button>
      </div>
      <p className="text-xs text-muted-foreground">Tip: the first photo is the hero image guests see first.</p>
    </CardContent></Card>
  )
}

/* ---------------- Generic List Editor ---------------- */
function ListEditor({ title, items, onChange, fields }) {
  const add = () => onChange([...(items || []), Object.fromEntries(fields.map(f => [f.key, '']))])
  const update = (i, patch) => onChange(items.map((it, idx) => idx === i ? { ...it, ...patch } : it))
  const remove = (i) => onChange(items.filter((_, idx) => idx !== i))

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">{title}</CardTitle>
        <Button size="sm" variant="outline" onClick={add}><Plus className="h-3.5 w-3.5 mr-1.5" />Add</Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {(items || []).length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}
        {(items || []).map((it, i) => (
          <div key={i} className="grid gap-2 p-3 rounded-xl bg-muted/40 relative">
            <button onClick={() => remove(i)} className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            {fields.map(f => (
              <div key={f.key} className="space-y-1">
                <Label className="text-xs">{f.label}</Label>
                {f.textarea
                  ? <Textarea rows={2} value={it[f.key] || ''} onChange={e => update(i, { [f.key]: e.target.value })} placeholder={f.placeholder} />
                  : <Input value={it[f.key] || ''} onChange={e => update(i, { [f.key]: e.target.value })} placeholder={f.placeholder} />
                }
              </div>
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

/* ---------------- Analytics ---------------- */
function AnalyticsView({ data }) {
  if (!data) return <Card><CardContent className="p-8 text-muted-foreground">Loading analytics…</CardContent></Card>
  const counts = data.counts || {}
  const last7 = data.last7Days || {}
  const max = Math.max(1, ...Object.values(last7))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'QR scans', value: counts.scan || 0, icon: QrCode },
          { label: 'AI questions', value: counts.concierge_query || 0, icon: Sparkles },
          { label: 'WiFi copies', value: counts.wifi_copy || 0, icon: Wifi },
          { label: 'Total events', value: data.totalEvents || 0, icon: BarChart3 },
        ].map((s, i) => (
          <Card key={i}><CardContent className="p-5">
            <s.icon className="h-4 w-4 text-muted-foreground" />
            <div className="text-3xl font-semibold mt-2">{s.value}</div>
            <div className="text-xs text-muted-foreground">{s.label}</div>
          </CardContent></Card>
        ))}
      </div>
      <Card><CardHeader><CardTitle className="text-base">Scans last 7 days</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-end gap-2 h-40">
            {Object.entries(last7).map(([day, v]) => (
              <div key={day} className="flex-1 flex flex-col items-center gap-2">
                <div className="w-full bg-primary/80 rounded-t-md transition-all" style={{ height: `${(v / max) * 100}%`, minHeight: 4 }} />
                <div className="text-[10px] text-muted-foreground">{day.slice(5)}</div>
                <div className="text-xs font-medium">{v}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* ---------------- Root App ---------------- */
function App() {
  const auth = useAuth()
  const [authMode, setAuthMode] = useState(null) // 'login' | 'register' | null

  if (auth.loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>

  if (auth.user) return <Dashboard user={auth.user} token={auth.token} onLogout={auth.logout} />

  return (
    <>
      <Landing onAuth={(m) => setAuthMode(m)} />
      <AuthDialog open={!!authMode} mode={authMode} onClose={() => setAuthMode(null)} onSuccess={(t, u) => { auth.login(t, u); setAuthMode(null) }} />
    </>
  )
}

export default App
