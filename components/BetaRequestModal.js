'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Sparkles, Loader2, X, Check, Mail } from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import api from '@/lib/api'
import { openMailto, copyText } from '@/lib/mailto'

/**
 * Premium beta access request modal.
 * Used everywhere a FREE user (or visitor) tries to access a paid plan.
 * Submits to POST /api/beta-request which stores the lead for admin follow-up.
 */
export default function BetaRequestModal({
  open,
  onClose,
  plan = 'PRO',
  source = 'unknown',
  defaultEmail = '',
  defaultName = '',
}) {
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [form, setForm] = useState({
    name: defaultName,
    email: defaultEmail,
    propertyType: '',
    propertiesCount: '',
    location: '',
    message: '',
  })

  const reset = () => {
    setDone(false)
    setForm({ name: defaultName, email: defaultEmail, propertyType: '', propertiesCount: '', location: '', message: '' })
  }

  const handleClose = () => {
    onClose()
    // small delay before reset so the closing animation looks clean
    setTimeout(reset, 220)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error('Please enter your name')
    if (!form.email.trim()) return toast.error('Please enter your email')
    setSubmitting(true)
    try {
      await api('beta-request', {
        method: 'POST',
        body: { ...form, plan, source },
      })
      setDone(true)
      toast.success('Thanks — we will contact you within 24 hours.')
    } catch (err) {
      toast.error(err?.message || 'Could not send your request')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-lg rounded-3xl p-0 overflow-hidden">
        <div className="relative p-7 md:p-8">
          <button
            onClick={handleClose}
            className="absolute right-4 top-4 h-9 w-9 rounded-full hover:bg-accent flex items-center justify-center text-muted-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          {!done ? (
            <>
              <DialogHeader>
                <div className="inline-flex items-center gap-2 self-start mb-2">
                  <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-amber-400 to-rose-300 flex items-center justify-center">
                    <Sparkles className="h-4 w-4 text-zinc-900" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {plan === 'PREMIUM' ? 'Premium beta' : 'Founding host'}
                  </span>
                </div>
                <DialogTitle className="font-display text-3xl tracking-tight">
                  Join Founding Hosts Beta
                </DialogTitle>
                <DialogDescription className="text-base mt-2">
                  Get FREE PRO access during beta. Limited spots available.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={submit} className="mt-6 space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Full name</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Ana Hostović"
                      className="rounded-xl"
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Email</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="ana@example.com"
                      className="rounded-xl"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Property type</Label>
                    <select
                      value={form.propertyType}
                      onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                      className="flex h-10 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <option value="">Select type…</option>
                      <option value="Apartment">Apartment</option>
                      <option value="Villa">Villa</option>
                      <option value="House">House</option>
                      <option value="Holiday home">Holiday home</option>
                      <option value="Boutique hotel">Boutique hotel</option>
                      <option value="B&amp;B">B&amp;B</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Number of properties</Label>
                    <Input
                      value={form.propertiesCount}
                      onChange={(e) => setForm({ ...form, propertiesCount: e.target.value })}
                      placeholder="e.g. 3"
                      className="rounded-xl"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Location</Label>
                  <Input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Istria, Croatia"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Short message (optional)</Label>
                  <Textarea
                    rows={3}
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="What do you want from StayPilot? Any feature requests?"
                    className="rounded-xl"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  size="lg"
                  className="w-full rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 border-0 font-semibold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Sending…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Request Beta Access
                    </>
                  )}
                </Button>
                <p className="text-[11px] text-muted-foreground text-center">
                  Founding Hosts are approved manually. Limited spots available.
                </p>
              </form>
            </>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-6"
            >
              <div className="h-16 w-16 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg mb-4">
                <Check className="h-7 w-7 text-white" />
              </div>
              <h3 className="font-display text-2xl tracking-tight">Thanks! 🙏</h3>
              <p className="text-muted-foreground mt-2 max-w-sm mx-auto">
                Your request was received at <strong>{form.email}</strong>. We <strong>manually review every Founding Host request</strong> and will contact you within <strong>24 hours</strong>.
              </p>
              <div className="flex gap-2 justify-center mt-6">
                <Button variant="outline" onClick={handleClose} className="rounded-full">
                  Close
                </Button>
                <Button
                  onClick={async () => {
                    const to = 'tfrancet1985@gmail.com'
                    const subject = 'StayPilot Beta Question'
                    const body = `Hi Tomislav,\r\n\r\nI have a question about StayPilot beta:\r\n\r\n`
                    // Try to copy address first (best-effort, never throws)
                    const { copied } = await openMailto({ to, subject, body })
                    // ALWAYS show toast so user never feels nothing happened.
                    toast.success(copied ? `Email copied: ${to}` : `Email: ${to}`, {
                      description: copied
                        ? 'Opening your default email app… If nothing opens, paste from clipboard.'
                        : 'Tap "Copy email" or write to us manually.',
                      action: !copied ? {
                        label: 'Copy email',
                        onClick: async () => {
                          const ok = await copyText(to)
                          ok ? toast.success(`Copied: ${to}`) : toast.error('Could not copy — please copy manually')
                        },
                      } : undefined,
                      duration: 8000,
                    })
                  }}
                  className="rounded-full"
                >
                  <Mail className="h-4 w-4 mr-2" />
                  Contact us
                </Button>
              </div>
            </motion.div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
