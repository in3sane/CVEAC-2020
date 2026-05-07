'use client'

import { motion } from 'framer-motion'
import { Check, Lock, Sparkles, Crown, Mail, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

const FEATURES = {
  FREE: [
    { ok: true, text: '1 property' },
    { ok: true, text: 'Up to 3 photos per property' },
    { ok: true, text: 'Up to 5 recommendations per category' },
    { ok: true, text: 'QR code & guest page (English)' },
    { ok: false, text: 'AI Concierge (24/7 chat)' },
    { ok: false, text: 'AI smart suggestions (Google Maps)' },
    { ok: false, text: 'Analytics dashboard' },
    { ok: false, text: 'Multilingual guest experience (6 languages)' },
    { ok: false, text: 'Unlimited photos & uploads' },
  ],
  PRO: [
    { ok: true, text: 'Unlimited properties' },
    { ok: true, text: 'Unlimited photos & uploads' },
    { ok: true, text: 'Unlimited recommendations' },
    { ok: true, text: 'AI Concierge (24/7 chat)' },
    { ok: true, text: 'AI smart suggestions (Google Maps)' },
    { ok: true, text: 'Analytics dashboard' },
    { ok: true, text: 'Multilingual guest experience' },
    { ok: false, text: 'Custom branding' },
  ],
  PREMIUM: [
    { ok: true, text: 'Everything in Pro' },
    { ok: true, text: 'Custom branding (logo & colors)' },
    { ok: true, text: 'Priority AI responses' },
    { ok: true, text: 'Priority email support' },
  ],
}

const TIERS = [
  {
    key: 'FREE',
    name: 'Free',
    price: '€0',
    sub: 'forever',
    icon: Lock,
    accent: 'from-zinc-300 to-zinc-200 dark:from-zinc-700 dark:to-zinc-800',
    text: 'text-zinc-900 dark:text-zinc-100',
  },
  {
    key: 'PRO',
    name: 'Pro',
    price: '€9',
    sub: 'per month',
    icon: Sparkles,
    accent: 'from-violet-500 to-fuchsia-500',
    text: 'text-white',
    highlight: true,
  },
  {
    key: 'PREMIUM',
    name: 'Premium',
    price: '€29',
    sub: 'per month',
    icon: Crown,
    accent: 'from-amber-400 to-orange-500',
    text: 'text-white',
  },
]

export default function UpgradeModal({
  open,
  onClose,
  currentPlan = 'FREE',
  reason = '',
  requiredPlan = 'PRO',
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl rounded-3xl max-h-[92vh] overflow-y-auto p-0">
        <div className="relative p-6 md:p-8">
          <button
            onClick={onClose}
            className="absolute right-4 top-4 h-9 w-9 rounded-full hover:bg-accent flex items-center justify-center text-muted-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          <DialogHeader>
            <div className="inline-flex items-center gap-2 self-start mb-2">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Upgrade required
              </span>
            </div>
            <DialogTitle className="font-display text-3xl md:text-4xl tracking-tight">
              {reason
                ? reason
                : `Unlock ${requiredPlan === 'PREMIUM' ? 'Premium' : 'Pro'} features`}
            </DialogTitle>
            <DialogDescription className="text-base mt-2">
              You're currently on the <strong>{currentPlan}</strong> plan. Upgrade to access AI
              concierge, analytics, multilingual guests, and unlimited everything.
            </DialogDescription>
          </DialogHeader>

          <div className="grid md:grid-cols-3 gap-4 mt-8">
            {TIERS.map((t) => {
              const Icon = t.icon
              const features = FEATURES[t.key]
              const isCurrent = t.key === currentPlan
              const isRecommended = t.key === requiredPlan && !isCurrent
              return (
                <motion.div
                  key={t.key}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className={`relative rounded-3xl border-2 p-6 ${
                    isRecommended
                      ? 'border-violet-500 shadow-xl shadow-violet-500/10'
                      : 'border-border'
                  } bg-card`}
                >
                  {isRecommended && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white text-[10px] font-bold tracking-wider uppercase px-3 py-1 rounded-full">
                      Recommended
                    </div>
                  )}
                  {isCurrent && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-foreground text-background text-[10px] font-bold tracking-wider uppercase px-3 py-1 rounded-full">
                      Current
                    </div>
                  )}
                  <div
                    className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${t.accent} flex items-center justify-center mb-4 shadow-md`}
                  >
                    <Icon className={`h-5 w-5 ${t.text}`} />
                  </div>
                  <div className="font-display text-2xl font-semibold">{t.name}</div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="font-display text-3xl font-bold">{t.price}</span>
                    <span className="text-xs text-muted-foreground">{t.sub}</span>
                  </div>
                  <ul className="mt-5 space-y-2">
                    {features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        {f.ok ? (
                          <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                        ) : (
                          <X className="h-4 w-4 text-muted-foreground/50 mt-0.5 shrink-0" />
                        )}
                        <span className={f.ok ? '' : 'text-muted-foreground line-through'}>
                          {f.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )
            })}
          </div>

          <div className="mt-8 rounded-2xl bg-muted/40 border border-dashed p-5 flex flex-col md:flex-row items-start md:items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-foreground text-background flex items-center justify-center">
                <Mail className="h-4 w-4" />
              </div>
              <div>
                <div className="font-medium">Ready to upgrade?</div>
                <p className="text-sm text-muted-foreground">
                  Plan upgrades are processed manually for now. Email us and we'll activate it
                  within 24 hours.
                </p>
              </div>
            </div>
            <div className="flex gap-2 md:ml-auto">
              <Button variant="outline" onClick={onClose} className="rounded-full">
                Maybe later
              </Button>
              <Button asChild className="rounded-full">
                <a href="mailto:hello@staypilot.app?subject=StayPilot%20plan%20upgrade">
                  <Mail className="h-4 w-4 mr-2" />
                  Contact us
                </a>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
