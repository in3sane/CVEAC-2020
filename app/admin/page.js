'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  Compass, Users, Crown, Zap, Sparkles, Search, ShieldCheck, Building2, ArrowLeft,
  Loader2, Mail, MoreVertical, LogOut, Moon, Sun, Check, Inbox, Trash2, MapPin,
  StickyNote, Send, X, AlertTriangle, Clock, MessageCircle, Image as ImageIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import api from '@/lib/api'
import { openMailto, copyEmailPayload } from '@/lib/mailto'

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

function daysUntil(iso) {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  return Math.ceil(ms / (1000 * 60 * 60 * 24))
}

function TrialBadge({ user }) {
  if (!user?.trialEndDate || user.trialActive === false) return null
  const days = daysUntil(user.trialEndDate)
  if (days === null) return null
  const expired = days <= 0
  const warn = days > 0 && days <= 5
  const cls = expired
    ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
    : warn
      ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300'
      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${cls}`}>
      <Clock className="h-2.5 w-2.5" />
      {expired ? 'PRO expired' : `${days}d left`}
    </span>
  )
}

function StatusBadge({ status }) {
  const map = {
    NEW: { label: 'New', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' },
    APPROVED: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
    REJECTED: { label: 'Rejected', cls: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300' },
  }
  const m = map[status?.toUpperCase()] || map.NEW
  return <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium ${m.cls}`}>{m.label}</span>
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
  const [authChecked, setAuthChecked] = useState(false)
  const [tab, setTab] = useState('users')
  // Users
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState(null)
  const [query, setQuery] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [updating, setUpdating] = useState(null)
  const [editingUser, setEditingUser] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  // Beta requests
  const [requests, setRequests] = useState([])
  const [loadingReqs, setLoadingReqs] = useState(false)
  const [reqFilter, setReqFilter] = useState('all')
  // Feedback
  const [feedback, setFeedback] = useState([])
  const [loadingFeedback, setLoadingFeedback] = useState(false)
  const [feedbackPreview, setFeedbackPreview] = useState(null)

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

  const loadUsers = async (q = '') => {
    setLoadingUsers(true)
    try {
      const { users, stats } = await api('admin/users' + (q ? `?q=${encodeURIComponent(q)}` : ''), { token })
      setUsers(users || [])
      setStats(stats)
    } catch (e) { toast.error(e.message) }
    finally { setLoadingUsers(false) }
  }
  const loadRequests = async () => {
    setLoadingReqs(true)
    try {
      const { requests } = await api('admin/beta-requests', { token })
      setRequests(requests || [])
    } catch (e) { toast.error(e.message) }
    finally { setLoadingReqs(false) }
  }
  const loadFeedback = async () => {
    setLoadingFeedback(true)
    try {
      const { feedback } = await api('admin/feedback', { token })
      setFeedback(feedback || [])
    } catch (e) { toast.error(e.message) }
    finally { setLoadingFeedback(false) }
  }

  useEffect(() => { if (authChecked && token) { loadUsers(); loadRequests(); loadFeedback() } }, [authChecked, token])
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
      loadUsers(query)
    } catch (e) { toast.error(e.message) }
    finally { setUpdating(null) }
  }

  const activateTrial = async (userId, days = 30, plan = 'PRO') => {
    setUpdating(userId)
    try {
      await api(`admin/users/${userId}`, { method: 'PUT', token, body: { plan, trialDays: days } })
      toast.success(`${days}-day ${plan} trial activated`)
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

  const saveNotes = async (userId, notes) => {
    setUpdating(userId)
    try {
      await api(`admin/users/${userId}`, { method: 'PUT', token, body: { notes } })
      setUsers(us => us.map(u => u.id === userId ? { ...u, notes } : u))
      toast.success('Notes saved')
    } catch (e) { toast.error(e.message) }
    finally { setUpdating(null) }
  }

  const deleteUser = async (user) => {
    setUpdating(user.id)
    try {
      const res = await api(`admin/users/${user.id}`, { method: 'DELETE', token })
      toast.success(`Deleted ${user.email}${res.summary ? ` (${res.summary.propertiesDeleted} properties)` : ''}`)
      setUsers(us => us.filter(u => u.id !== user.id))
      setDeleteTarget(null)
      loadUsers(query)
    } catch (e) { toast.error(e.message) }
    finally { setUpdating(null) }
  }

  const decideRequest = async (reqId, status) => {
    try {
      const { request, upgraded, email } = await api(`admin/beta-requests/${reqId}`, { method: 'PUT', token, body: { status } })
      setRequests(rs => rs.map(r => r.id === reqId ? request : r))
      if (status === 'APPROVED') {
        if (email?.ok) {
          toast.success('PRO activated and email sent.', {
            description: upgraded ? `${upgraded.email} → ${upgraded.plan} · 30-day trial` : 'User will activate on register',
          })
        } else {
          toast.warning('PRO activated but email delivery failed.', {
            description: email?.error || (email?.skipped ? 'Email service not configured' : 'See server logs for details'),
          })
        }
        loadUsers(query)
      } else {
        toast.success(`Marked ${status.toLowerCase()}`)
      }
    } catch (e) { toast.error(e.message) }
  }

  const sendActivationEmail = async (req) => {
    const baseUrl = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_BASE_URL)
      || (typeof window !== 'undefined' ? window.location.origin : 'https://staypilot.app')
    const subject = '🎉 Your StayPilot PRO Beta Access Is Ready'
    const body = `Hi ${req.name || 'there'},

Great news — your StayPilot Founding Host beta access has been approved 🎉

Your PRO beta is now active.

Login here:
${baseUrl}

You now have access to:
✅ PRO features
✅ AI Concierge
✅ Multiple properties
✅ Local recommendations
✅ Analytics

If you need help setting up your first property, simply reply to this email.

Welcome to StayPilot 🚀

Tomislav
Founder — StayPilot`

    const opened = openMailto({ to: req.email, subject, body })
    if (opened) {
      // Detect if mail client actually handled it: many browsers in iframe or
      // without a default mailto handler will silently no-op. Offer copy fallback.
      toast.success('Opening your email client…', {
        description: 'If nothing opens, click "Copy email" below.',
        action: {
          label: 'Copy email',
          onClick: async () => {
            const ok = await copyEmailPayload({ to: req.email, subject, body })
            ok ? toast.success('Email copied to clipboard') : toast.error('Could not copy — please copy manually')
          },
        },
        duration: 8000,
      })
    } else {
      const ok = await copyEmailPayload({ to: req.email, subject, body })
      if (ok) toast.success('Email copied to clipboard — paste it in your mail app.')
      else toast.error('Could not open mail client. Please email manually.')
    }
  }

  const deleteRequest = async (req) => {
    if (!confirm(`Delete the beta request from ${req.email}?`)) return
    try {
      await api(`admin/beta-requests/${req.id}`, { method: 'DELETE', token })
      setRequests(rs => rs.filter(r => r.id !== req.id))
      toast.success('Deleted')
    } catch (e) { toast.error(e.message) }
  }

  const filteredRequests = useMemo(() => {
    if (reqFilter === 'all') return requests
    return requests.filter(r => (r.status || 'NEW').toUpperCase() === reqFilter)
  }, [requests, reqFilter])

  const newCount = useMemo(() => requests.filter(r => (r.status || 'NEW').toUpperCase() === 'NEW').length, [requests])
  const approvedCount = useMemo(() => requests.filter(r => (r.status || 'NEW').toUpperCase() === 'APPROVED').length, [requests])
  const FOUNDING_LIMIT = 25
  const spotsTaken = approvedCount
  const spotsRemaining = Math.max(0, FOUNDING_LIMIT - spotsTaken)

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
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <p className="text-sm text-muted-foreground">Platform admin</p>
          <h1 className="font-display text-4xl md:text-5xl tracking-tight mt-1">Founding Hosts beta</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl">
            Manage hosts, plans and beta access. <strong>{spotsTaken}/{FOUNDING_LIMIT}</strong> Founding Host spots taken
            {spotsRemaining > 0 && <> · <span className="text-emerald-600 dark:text-emerald-400 font-medium">{spotsRemaining} spots remaining</span></>}.
          </p>
        </motion.div>

        {/* Stats tiles */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-6">
          {[
            { label: 'Total users', value: stats?.total ?? '—', icon: Users, gradient: 'from-zinc-700 to-zinc-500' },
            { label: 'Free', value: stats?.FREE ?? '—', icon: Sparkles, gradient: 'from-zinc-400 to-zinc-300' },
            { label: 'Pro', value: stats?.PRO ?? '—', icon: Zap, gradient: 'from-blue-500 to-cyan-400' },
            { label: 'Premium', value: stats?.PREMIUM ?? '—', icon: Crown, gradient: 'from-amber-500 to-orange-400' },
            { label: 'Properties', value: stats?.totalProperties ?? '—', icon: Building2, gradient: 'from-emerald-500 to-teal-400' },
            { label: 'Beta inbox', value: newCount, icon: Inbox, gradient: 'from-rose-500 to-pink-400' },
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

        {/* Tabs */}
        <div className="flex gap-2 mb-5 border-b">
          {[
            { key: 'users', label: 'Users', icon: Users, count: stats?.total },
            { key: 'beta', label: 'Beta Requests', icon: Inbox, count: newCount, accent: newCount > 0 },
            { key: 'feedback', label: 'Feedback', icon: MessageCircle, count: feedback.length },
          ].map(t => {
            const Icon = t.icon
            const active = tab === t.key
            return (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition ${active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                <Icon className="h-4 w-4" />
                {t.label}
                {t.count > 0 && (
                  <span className={`text-[10px] px-1.5 rounded-full ${t.accent ? 'bg-rose-500 text-white' : 'bg-muted'}`}>{t.count}</span>
                )}
                {active && <motion.div layoutId="adminTab" className="absolute inset-x-0 -bottom-px h-0.5 bg-foreground" />}
              </button>
            )
          })}
        </div>

        {tab === 'users' && (
          <UsersTab
            users={users}
            loading={loadingUsers}
            query={query}
            setQuery={setQuery}
            updating={updating}
            me={me}
            setPlan={setPlan}
            activateTrial={activateTrial}
            toggleAdmin={toggleAdmin}
            onEdit={setEditingUser}
            onDelete={setDeleteTarget}
          />
        )}

        {tab === 'beta' && (
          <BetaTab
            requests={filteredRequests}
            loading={loadingReqs}
            filter={reqFilter}
            setFilter={setReqFilter}
            counts={{
              NEW: requests.filter(r => (r.status || 'NEW').toUpperCase() === 'NEW').length,
              APPROVED: approvedCount,
              REJECTED: requests.filter(r => (r.status || 'NEW').toUpperCase() === 'REJECTED').length,
            }}
            decide={decideRequest}
            sendEmail={sendActivationEmail}
            onDelete={deleteRequest}
          />
        )}

        {tab === 'feedback' && (
          <FeedbackTab
            items={feedback}
            loading={loadingFeedback}
            onPreview={setFeedbackPreview}
          />
        )}

        <p className="text-xs text-muted-foreground mt-8 text-center">
          Beta access is currently activated manually. Online payments coming soon.
        </p>
      </div>

      <UserNotesSheet user={editingUser} onClose={() => setEditingUser(null)} onSave={saveNotes} />
      <DeleteUserDialog user={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={deleteUser} />
      <FeedbackPreviewDialog item={feedbackPreview} onClose={() => setFeedbackPreview(null)} />
    </div>
  )
}

/* ---------------- Feedback tab ---------------- */
function FeedbackTab({ items, loading, onPreview }) {
  return (
    <Card className="rounded-3xl border-0 luxe-shadow overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="min-w-[220px]">User</TableHead>
              <TableHead className="min-w-[280px]">Message</TableHead>
              <TableHead className="text-right">Properties</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right pr-6">Screenshot</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mx-auto" />
              </TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="text-center py-16 text-muted-foreground">
                <MessageCircle className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <div className="font-medium">No feedback yet</div>
                <div className="text-xs">Beta hosts can submit feedback from their dashboard.</div>
              </TableCell></TableRow>
            ) : (
              items.map(f => (
                <TableRow key={f.id} className="hover:bg-muted/30 align-top">
                  <TableCell>
                    <div className="font-medium">{f.userName || '—'}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 truncate"><Mail className="h-3 w-3 shrink-0" />{f.userEmail}</div>
                    <div className="mt-1"><PlanBadge plan={f.plan || 'FREE'} /></div>
                  </TableCell>
                  <TableCell className="max-w-md">
                    <div className="space-y-1.5 text-sm">
                      {f.likes && (
                        <div className="flex gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <div className="whitespace-pre-wrap"><span className="text-muted-foreground text-xs">Likes:</span> {f.likes}</div>
                        </div>
                      )}
                      {f.confusing && (
                        <div className="flex gap-2">
                          <span className="h-3.5 w-3.5 rounded-full bg-amber-500 shrink-0 mt-0.5 flex items-center justify-center"><span className="h-1.5 w-1.5 rounded-full bg-white" /></span>
                          <div className="whitespace-pre-wrap"><span className="text-muted-foreground text-xs">Confusing:</span> {f.confusing}</div>
                        </div>
                      )}
                      {f.wishlist && (
                        <div className="flex gap-2">
                          <span className="h-3.5 w-3.5 rounded-full bg-violet-500 shrink-0 mt-0.5 flex items-center justify-center"><span className="h-1.5 w-1.5 rounded-full bg-white" /></span>
                          <div className="whitespace-pre-wrap"><span className="text-muted-foreground text-xs">Wishlist:</span> {f.wishlist}</div>
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium">{f.propertyCount}</TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{relativeTime(f.createdAt)}</TableCell>
                  <TableCell className="text-right pr-4">
                    {f.screenshot ? (
                      <button
                        onClick={() => onPreview(f)}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 h-8 text-xs font-medium bg-muted hover:bg-accent transition"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        View
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground/60">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  )
}

function FeedbackPreviewDialog({ item, onClose }) {
  if (!item) return null
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{item.userName || item.userEmail}'s screenshot</DialogTitle>
          <DialogDescription className="text-xs">
            Submitted {relativeTime(item.createdAt)}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-2xl overflow-hidden border bg-muted">
          <img src={item.screenshot} alt="Feedback screenshot" className="w-full max-h-[70vh] object-contain" />
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------- Users tab ---------------- */
function UsersTab({ users, loading, query, setQuery, updating, me, setPlan, activateTrial, toggleAdmin, onEdit, onDelete }) {
  return (
    <>
      <div className="relative mb-4 max-w-md">
        <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by email or name…" className="pl-10 rounded-full" />
      </div>
      <Card className="rounded-3xl border-0 luxe-shadow overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="min-w-[260px]">User</TableHead>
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
                          <div className="font-medium flex items-center gap-1.5 flex-wrap">
                            {u.name || '—'}
                            {u.is_admin && <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 rounded-full"><ShieldCheck className="h-2.5 w-2.5 mr-0.5" />Admin</Badge>}
                            {u.foundingHost && <Badge className="text-[10px] px-1.5 py-0 h-4 rounded-full bg-gradient-to-r from-amber-300 to-rose-200 text-zinc-900">Founding</Badge>}
                            {u.notes && <StickyNote className="h-3 w-3 text-amber-500" />}
                          </div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1 truncate"><Mail className="h-3 w-3 shrink-0" />{u.email}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 items-start">
                        <PlanBadge plan={u.plan} />
                        <TrialBadge user={u} />
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium">{u.propertyCount}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{relativeTime(u.lastLoginAt)}</TableCell>
                    <TableCell className="text-right pr-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {u.plan === 'FREE' && (
                          <Button size="sm" variant="outline" className="rounded-full h-8" disabled={updating === u.id} onClick={() => activateTrial(u.id, 30, 'PRO')}>
                            <Sparkles className="h-3 w-3 mr-1" />Activate PRO 30d
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="rounded-full h-8 w-8" disabled={updating === u.id}>
                              {updating === u.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-2xl w-60">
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
                            <DropdownMenuLabel className="text-xs">Founding Host trial</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => activateTrial(u.id, 30, 'PRO')} className="rounded-xl gap-2">
                              <Sparkles className="h-4 w-4" />Activate 30-day PRO
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => activateTrial(u.id, 60, 'PRO')} className="rounded-xl gap-2">
                              <Sparkles className="h-4 w-4" />Activate 60-day PRO
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onEdit(u)} className="rounded-xl gap-2">
                              <StickyNote className="h-4 w-4" />Notes & details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => toggleAdmin(u)} className="rounded-xl gap-2" disabled={u.id === me?.id}>
                              <ShieldCheck className="h-4 w-4" />
                              {u.is_admin ? 'Remove admin' : 'Make admin'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => onDelete(u)}
                              disabled={u.id === me?.id}
                              className="rounded-xl gap-2 text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete user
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
    </>
  )
}

/* ---------------- Beta requests tab ---------------- */
function BetaTab({ requests, loading, filter, setFilter, counts, decide, sendEmail, onDelete }) {
  const FILTERS = [
    { key: 'all', label: 'All', count: counts.NEW + counts.APPROVED + counts.REJECTED },
    { key: 'NEW', label: 'New', count: counts.NEW, accent: 'bg-blue-500' },
    { key: 'APPROVED', label: 'Approved', count: counts.APPROVED },
    { key: 'REJECTED', label: 'Rejected', count: counts.REJECTED },
  ]
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition flex items-center gap-1.5 ${filter === f.key ? 'bg-foreground text-background' : 'bg-muted hover:bg-accent text-foreground'}`}>
            {f.label}
            <span className={`text-[10px] px-1.5 rounded-full ${filter === f.key ? 'bg-background/20' : f.accent ? f.accent + ' text-white' : 'bg-foreground/10'}`}>{f.count}</span>
          </button>
        ))}
      </div>

      <Card className="rounded-3xl border-0 luxe-shadow overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="min-w-[220px]">Lead</TableHead>
                <TableHead>Properties</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead className="text-right pr-6">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin mx-auto" />
                </TableCell></TableRow>
              ) : requests.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-16 text-muted-foreground">
                  <Inbox className="h-10 w-10 mx-auto mb-3 opacity-40" />
                  <div className="font-medium">No beta requests yet</div>
                  <div className="text-xs">Beta requests submitted from the landing page will appear here.</div>
                </TableCell></TableRow>
              ) : (
                requests.map(r => {
                  const status = (r.status || 'NEW').toUpperCase()
                  return (
                    <TableRow key={r.id} className="hover:bg-muted/30">
                      <TableCell>
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 truncate"><Mail className="h-3 w-3 shrink-0" />{r.email}</div>
                        {r.message && <div className="text-xs text-muted-foreground mt-1 max-w-xs whitespace-pre-wrap line-clamp-2">{r.message}</div>}
                      </TableCell>
                      <TableCell className="text-sm">{r.propertiesCount || '—'}</TableCell>
                      <TableCell className="text-sm">
                        {r.location ? (
                          <span className="inline-flex items-center gap-1 text-muted-foreground"><MapPin className="h-3 w-3" />{r.location}</span>
                        ) : '—'}
                      </TableCell>
                      <TableCell><PlanBadge plan={r.plan || 'PRO'} /></TableCell>
                      <TableCell><StatusBadge status={status} /></TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">{relativeTime(r.createdAt)}</TableCell>
                      <TableCell className="text-right pr-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {status === 'NEW' && (
                            <>
                              <Button size="sm" onClick={() => decide(r.id, 'APPROVED')} className="rounded-full h-8 bg-emerald-600 hover:bg-emerald-700 text-white">
                                <Check className="h-3 w-3 mr-1" />Approve PRO
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => decide(r.id, 'REJECTED')} className="rounded-full h-8">
                                Reject
                              </Button>
                            </>
                          )}
                          {status === 'APPROVED' && (
                            <Button size="sm" variant="outline" onClick={() => sendEmail(r)} className="rounded-full h-8">
                              <Send className="h-3 w-3 mr-1" />Send email manually
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" className="rounded-full h-8 w-8">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-2xl w-56">
                              {status !== 'APPROVED' && <DropdownMenuItem onClick={() => decide(r.id, 'APPROVED')} className="rounded-xl gap-2"><Check className="h-4 w-4" />Approve PRO</DropdownMenuItem>}
                              {status !== 'REJECTED' && <DropdownMenuItem onClick={() => decide(r.id, 'REJECTED')} className="rounded-xl gap-2"><X className="h-4 w-4" />Reject</DropdownMenuItem>}
                              {status !== 'NEW' && <DropdownMenuItem onClick={() => decide(r.id, 'NEW')} className="rounded-xl gap-2"><Inbox className="h-4 w-4" />Mark as new</DropdownMenuItem>}
                              <DropdownMenuItem onClick={() => sendEmail(r)} className="rounded-xl gap-2"><Send className="h-4 w-4" />Compose email</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => onDelete(r)} className="rounded-xl gap-2 text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30">
                                <Trash2 className="h-4 w-4" />Delete request
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  )
}

/* ---------------- User notes side sheet ---------------- */
function UserNotesSheet({ user, onClose, onSave }) {
  const [notes, setNotes] = useState('')
  useEffect(() => { if (user) setNotes(user.notes || '') }, [user?.id])
  if (!user) return null
  const trialDays = daysUntil(user.trialEndDate)
  return (
    <Sheet open={!!user} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">Host details</SheetTitle>
          <SheetDescription className="text-sm">Internal admin info — not visible to the user.</SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-5">
          <div className="space-y-1.5">
            <Label className="text-xs">Email</Label>
            <div className="text-sm font-medium">{user.email}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Plan</Label>
              <div className="mt-1"><PlanBadge plan={user.plan} /></div>
            </div>
            <div>
              <Label className="text-xs">Properties</Label>
              <div className="text-sm mt-1">{user.propertyCount}</div>
            </div>
          </div>
          {user.trialEndDate && (
            <div className="rounded-2xl border bg-muted/40 p-4">
              <div className="text-xs text-muted-foreground mb-1">Founding Host trial</div>
              <div className="font-medium">
                {trialDays > 0 ? `${trialDays} days remaining` : 'Expired'}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {user.trialStartDate && <>Started {new Date(user.trialStartDate).toLocaleDateString()} · </>}
                Ends {new Date(user.trialEndDate).toLocaleDateString()}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs">Internal notes</Label>
            <Textarea
              rows={6}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. active tester · contacted on 12 May · has 3 villas in Istria · gave good feedback on AI concierge"
              className="rounded-xl"
            />
            <p className="text-[11px] text-muted-foreground">Visible only to admins.</p>
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="ghost" onClick={onClose} className="rounded-full">Close</Button>
            <Button onClick={() => { onSave(user.id, notes); onClose() }} className="rounded-full">Save notes</Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/* ---------------- Delete user confirmation dialog ---------------- */
function DeleteUserDialog({ user, onClose, onConfirm }) {
  const [confirming, setConfirming] = useState(false)
  const [typedEmail, setTypedEmail] = useState('')
  useEffect(() => { setTypedEmail('') }, [user?.id])
  if (!user) return null
  const matches = typedEmail.trim().toLowerCase() === (user.email || '').toLowerCase()
  const hasInput = typedEmail.trim().length > 0
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <div className="h-12 w-12 rounded-2xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center mb-3">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <DialogTitle className="font-display text-2xl">Delete user permanently?</DialogTitle>
          <DialogDescription className="text-sm pt-2">
            This will permanently delete <strong>{user.email}</strong> and all related properties, recommendations, uploads and data. <strong>This action cannot be undone.</strong>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5 mt-2">
          <Label className="text-xs">
            To confirm, type <span className="font-mono font-semibold text-foreground select-all">{user.email}</span> below
          </Label>
          <Input
            value={typedEmail}
            onChange={e => setTypedEmail(e.target.value)}
            placeholder={user.email}
            className={`rounded-xl ${hasInput ? (matches ? 'border-emerald-400 focus-visible:ring-emerald-400' : 'border-red-400 focus-visible:ring-red-400') : ''}`}
            autoFocus
          />
          <div className="text-[11px] flex items-center gap-1.5 mt-1 min-h-[16px]">
            {!hasInput && (
              <span className="text-muted-foreground">The Delete button activates once the email matches.</span>
            )}
            {hasInput && matches && (
              <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <Check className="h-3 w-3" /> Confirmed — you can delete now.
              </span>
            )}
            {hasInput && !matches && (
              <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                <X className="h-3 w-3" /> Email does not match. Type it exactly as shown above.
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2 justify-end mt-4">
          <Button variant="outline" onClick={onClose} className="rounded-full">Cancel</Button>
          <Button
            disabled={!matches || confirming}
            onClick={async () => { setConfirming(true); try { await onConfirm(user) } finally { setConfirming(false) } }}
            className="rounded-full bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
          >
            {confirming ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
            {matches ? 'Delete forever' : 'Type email to enable'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
