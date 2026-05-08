'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Lock, Sparkles, Crown, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import BetaRequestModal from '@/components/BetaRequestModal'

const FEATURES = {
  FREE: [
    { ok: true, text: '1 property' },
    { ok: true, text: 'QR code & guest mobile experience' },
    { ok: true, text: 'Basic guest guide' },
    { ok: true, text: 'Basic AI concierge' },
    { ok: true, text: 'Local recommendations' },
    { ok: false, text: 'Unlimited AI concierge' },
    { ok: false, text: 'AI smart suggestions (Google Maps)' },
    { ok: false, text: 'Analytics dashboard' },
    { ok: false, text: 'Multilingual guest experience (6 languages)' },
    { ok: false, text: 'Unlimited photos & uploads' },
  ],
  PRO: [
    { ok: true, text: 'Up to 5 properties' },
    { ok: true, text: 'Unlimited AI concierge' },
    { ok: true, text: 'AI smart suggestions (Google Maps)' },
    { ok: true, text: 'Multilingual support' },
    { ok: true, text: 'Analytics dashboard' },
    { ok: true, text: 'Custom branding' },
    { ok: true, text: 'Priority support' },
  ],
  PREMIUM: [
    { ok: true, text: 'Unlimited properties' },
    { ok: true, text: 'White-label PWA' },
    { ok: true, text: 'Advanced analytics' },
    { ok: true, text: 'Team management' },
    { ok: true, text: 'Auto-translations' },
    { ok: true, text: 'Dedicated support' },
    { ok: true, text: 'Future premium AI features' },
  ],
}

const TIERS = [
  {
    key: 'FREE',
    name: 'Free',
    price: '€0',
    sub: 'Free forever',
    icon: Lock,
    accent: 'from-zinc-300 to-zinc-200 dark:from-zinc-700 dark:to-zinc-800',
    text: 'text-zinc-900 dark:text-zinc-100',
  },
  {
    key: 'PRO',
    name: 'Pro',
    price: '€9.99',
    sub: 'per month',
    tagline: 'Early adopter pricing',
    icon: Sparkles,
    accent: 'from-violet-500 to-fuchsia-500',
    text: 'text-white',
    highlight: true,
  },
  {
    key: 'PREMIUM',
    name: 'Premium',
    price: '€19.99',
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
  userEmail = '',
  userName = '',
}) {
  const [betaOpen, setBetaOpen] = useState(false)

  const requestAccess = () => {
    onClose()
    // small delay so the closing animation is clean before opening next modal
    setTimeout(() => setBetaOpen(true), 220)
  }

  return (
    <>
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
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-amber-400 to-rose-300 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-zinc-900" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                This is a {requiredPlan === 'PREMIUM' ? 'Premium' : 'Pro'} feature
              </span>
            </div>
            <DialogTitle className="font-display text-3xl md:text-4xl tracking-tight">
              {reason ? reason : `Unlock ${requiredPlan === 'PREMIUM' ? 'Premium' : 'Pro'} features`}
            </DialogTitle>
            <DialogDescription className="text-base mt-2">
              <strong>Founding Hosts currently receive free PRO access during beta.</strong>{' '}
              Request access and we'll activate it manually within 24 hours.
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
                  {t.tagline && (
                    <div className="mt-2 inline-flex items-center gap-1 self-start rounded-full bg-violet-500/10 border border-violet-500/30 text-violet-700 dark:text-violet-300 text-[10px] tracking-wide px-2 py-0.5">
                      <Sparkles className="h-2.5 w-2.5" />
                      {t.tagline}
                    </div>
                  )}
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

          <div className="mt-8 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-rose-50 dark:from-amber-950/20 dark:via-background dark:to-rose-950/20 border border-amber-300/30 p-5 flex flex-col md:flex-row items-start md:items-center gap-4">
            <div className="flex items-center gap-3 flex-1">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-amber-300 to-rose-300 flex items-center justify-center text-zinc-900">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-medium">Founding Host program · Beta access</div>
                <p className="text-sm text-muted-foreground">
                  Free PRO access during beta. Activated manually within 24 hours — no payment required yet.
                </p>
              </div>
            </div>
            <div className="flex gap-2 md:ml-auto">
              <Button variant="outline" onClick={onClose} className="rounded-full">
                Maybe later
              </Button>
              <Button
                onClick={requestAccess}
                className="rounded-full bg-gradient-to-r from-amber-300 to-rose-200 hover:opacity-95 text-zinc-900 font-semibold border-0"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                Request {requiredPlan} Access
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    <BetaRequestModal
      open={betaOpen}
      onClose={() => setBetaOpen(false)}
      plan={requiredPlan}
      source="upgrade-modal"
      defaultEmail={userEmail}
      defaultName={userName}
    />
    </>
  )
}
