'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  Compass, Users, Crown, Zap, Sparkles, Search, ShieldCheck, Building2, ArrowLeft,
  Loader2, ChevronDown, Mail, Calendar, Clock, MoreVertical, LogOut, Moon, Sun, Check,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import api from '@/lib/api'

const PLANS = [
  { value: 'FREE', label: 'Free', icon: Sparkles, color: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' },
  { value: 'PRO', label: 'Pro', icon: Zap, color: 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' },
  { value: 'PREMIUM', label: 'Premium', icon: Crown, color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' },
]

function PlanBadge({ plan }) {
  const p = PLANS.find(x => x.value === plan) || PLANS[0]
  const Icon = p.icon
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${p.color}`}>
      <Icon className="h-3 w-3" />{p.label}
    </span>
  )
}

function relativeTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso); const now = Date.now()
  const diff = (now - d.getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago'
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago'
  if (diff < 86400 * 30) return Math.floor(diff / 86400) + 'd ago'
  return d.toLocaleDateString()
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
    <Button variant="ghost" size="icon" onClick={toggle} className="rounded-full">
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  )
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-zinc-900 to-zinc-700 dark:from-white dark:to-zinc-300 flex items-center justify-center shadow-lg">
        <Compass className="h-4 w-4 text-white dark:text-zinc-900" />
      </div>
      <span className="font-display font-semibold tracking-tight text-lg">StayPilot</span>
    </div>
  )
}

export default function AdminPage() {
  const router = useRouter()
  const [token, setToken] = useState(null)
  const [me, setMe] = useState(null)
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [authChecked, setAuthChecked] = useState(false)
  const [updating, setUpdating] = useState(null) // user id being updated

  // Auth check
  useEffect(() => {
    const t = typeof window !== 'undefined' ? localStorage.getItem('sp-token') : null
    if (!t) { router.replace('/'); return }
    setToken(t)
    api('auth/me', { token: t })
      .then(({ user }) => {
        if (!user || !user.is_admin) {
          toast.error('Admin access required')
          router.replace('/')
          return
        }
        setMe(user)
        setAuthChecked(true)
      })
      .catch(() => {
        localStorage.removeItem('sp-token')
        router.replace('/')
      })
  }, [router])

  // Load users
  const loadUsers = async (q = '') => {
    setLoading(true)
    try {
      const { users, stats } = await api('admin/users' + (q ? `?q=${encodeURIComponent(q)}` : ''), { token })
      setUsers(users || [])
      setStats(stats)
    } catch (e) { toast.error(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (authChecked && token) loadUsers() }, [authChecked, token])

  // Debounced search
  useEffect(() => {
    if (!authChecked) return
    const t = setTimeout(() => loadUsers(query), 250)
    return () => clearTimeout(t)
  }, [query])

  const setPlan = async (userId, plan) => {
    setUpdating(userId)
    try {
      await api(`admin/users/${userId}`, { method: 'PUT', token, body: { plan } })
      setUsers(us => us.map(u => u.id === userId ? { ...u, plan } : u))
      toast.success(`Plan changed to ${plan}`)
      // refresh stats
      loadUsers(query)
    } catch (e) { toast.error(e.message) }
    finally { setUpdating(null) }
  }

  const toggleAdmin = async (user) => {
    if (!confirm(user.is_admin ? `Demote ${user.email} from admin?` : `Make ${user.email} an admin?`)) return
    setUpdating(user.id)
    try {
      await api(`admin/users/${user.id}`, { method: 'PUT', token, body: { is_admin: !user.is_admin } })
      setUsers(us => us.map(u => u.id === user.id ? { ...u, is_admin: !user.is_admin } : u))
      toast.success(user.is_admin ? 'Demoted' : 'Promoted to admin')
      loadUsers(query)
    } catch (e) { toast.error(e.message) }
    finally { setUpdating(null) }
  }

  const logout = () => {
    localStorage.removeItem('sp-token')
    router.replace('/')
  }

  if (!authChecked) return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  )

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 glass border-b">
        <div className="container flex items-center justify-between py-3 gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="sm" onClick={() => router.push('/')} className="rounded-full"><ArrowLeft className="h-4 w-4 mr-1" />Dashboard</Button>
            <Separator orientation="vertical" className="h-6 hidden md:block" />
            <Logo />
            <Badge variant="secondary" className="ml-2 rounded-full hidden md:inline-flex"><ShieldCheck className="h-3 w-3 mr-1" />Admin</Badge>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <div className="hidden md:flex items-center gap-2 text-sm pl-2">
              <div className="h-8 w-8 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-white text-xs font-semibold">
                {(me?.name || me?.email || '?').charAt(0).toUpperCase()}
              </div>
              <span className="font-medium">{me?.name || me?.email}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={logout} className="rounded-full"><LogOut className="h-4 w-4 mr-1.5" />Sign out</Button>
          </div>
        </div>
      </header>

      <div className="container py-10">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-10">
          <p className="text-sm text-muted-foreground">Platform admin</p>
          <h1 className="font-display text-4xl md:text-5xl tracking-tight mt-1 flex items-center gap-3">
            Users
            <Badge variant="outline" className="rounded-full text-base font-normal py-1">{stats?.total || 0}</Badge>
          </h1>
          <p className="text-muted-foreground mt-2">Manage hosts, plans and access on StayPilot.</p>
        </motion.div>

        {/* Stats tiles */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {[
            { label: 'Total users', value: stats?.total ?? '—', icon: Users, gradient: 'from-zinc-700 to-zinc-500' },
            { label: 'Free', value: stats?.FREE ?? '—', icon: Sparkles, gradient: 'from-zinc-400 to-zinc-300' },
            { label: 'Pro', value: stats?.PRO ?? '—', icon: Zap, gradient: 'from-blue-500 to-cyan-400' },
            { label: 'Premium', value: stats?.PREMIUM ?? '—', icon: Crown, gradient: 'from-amber-500 to-orange-400' },
            { label: 'Properties', value: stats?.totalProperties ?? '—', icon: Building2, gradient: 'from-emerald-500 to-teal-400' },
          ].map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className="rounded-2xl border-0 luxe-shadow overflow-hidden relative">
                <div className={`absolute -top-8 -right-8 h-24 w-24 rounded-full bg-gradient-to-br ${s.gradient} opacity-20 blur-2xl`} />
                <CardContent className="p-4 relative">
                  <div className={`h-8 w-8 rounded-xl bg-gradient-to-br ${s.gradient} flex items-center justify-center text-white shadow-md mb-2`}>
                    <s.icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="font-display text-2xl font-semibold">{s.value}</div>
                  <div className="text-[11px] text-muted-foreground">{s.label}</div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Search */}
        <div className="relative mb-4 max-w-md">
          <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by email or name…" className="pl-10 rounded-full" />
        </div>

        {/* Users table */}
        <Card className="rounded-3xl border-0 luxe-shadow overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="min-w-[220px]">User</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead className="text-right">Properties</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last login</TableHead>
                  <TableHead className="text-right pr-6">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto" />
                  </TableCell></TableRow>
                ) : users.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">No users found.</TableCell></TableRow>
                ) : (
                  users.map(u => (
                    <TableRow key={u.id} className="hover:bg-muted/30">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className={`h-9 w-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 ${u.is_admin ? 'bg-gradient-to-br from-amber-400 to-amber-600' : 'bg-gradient-to-br from-zinc-500 to-zinc-700'}`}>
                            {(u.name || u.email).charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium flex items-center gap-1.5">
                              {u.name || '—'}
                              {u.is_admin && <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 rounded-full"><ShieldCheck className="h-2.5 w-2.5 mr-0.5" />Admin</Badge>}
                            </div>
                            <div className="text-xs text-muted-foreground flex items-center gap-1 truncate"><Mail className="h-3 w-3 shrink-0" />{u.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><PlanBadge plan={u.plan} /></TableCell>
                      <TableCell className="text-right font-medium">{u.propertyCount}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{relativeTime(u.lastLoginAt)}</TableCell>
                      <TableCell className="text-right pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick plan buttons */}
                          {u.plan !== 'PRO' && (
                            <Button size="sm" variant="outline" className="rounded-full h-8" disabled={updating === u.id} onClick={() => setPlan(u.id, 'PRO')}>
                              <Zap className="h-3 w-3 mr-1" />Upgrade
                            </Button>
                          )}
                          {u.plan !== 'FREE' && (
                            <Button size="sm" variant="ghost" className="rounded-full h-8 text-muted-foreground" disabled={updating === u.id} onClick={() => setPlan(u.id, 'FREE')}>
                              Downgrade
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="rounded-full h-8 w-8" disabled={updating === u.id}>
                                {updating === u.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-2xl w-56">
                              <DropdownMenuLabel className="text-xs">Change plan</DropdownMenuLabel>
                              {PLANS.map(p => {
                                const Icon = p.icon
                                return (
                                  <DropdownMenuItem key={p.value} onClick={() => setPlan(u.id, p.value)} className="rounded-xl gap-2">
                                    <Icon className="h-4 w-4" />
                                    <span className="flex-1">{p.label}</span>
                                    {u.plan === p.value && <Check className="h-3.5 w-3.5" />}
                                  </DropdownMenuItem>
                                )
                              })}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => toggleAdmin(u)} className="rounded-xl gap-2" disabled={u.id === me?.id}>
                                <ShieldCheck className="h-4 w-4" />
                                {u.is_admin ? 'Remove admin' : 'Make admin'}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        <p className="text-xs text-muted-foreground mt-6 text-center">
          For MVP, plans are managed manually here. Stripe integration will be added later.
        </p>
      </div>
    </div>
  )
}
