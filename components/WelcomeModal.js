'use client'

import { motion } from 'framer-motion'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Sparkles, Plus, Crown, Check } from 'lucide-react'

/**
 * Welcome modal shown to a Founding Host after admin approval.
 * Triggered when user.welcomePending === true.
 */
export default function WelcomeModal({ open, onClose, onCreateProperty, onExploreFeatures }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent
        className="sm:max-w-lg rounded-3xl border-0 p-0 overflow-hidden bg-gradient-to-br from-amber-50 via-rose-50 to-violet-50 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-900"
      >
        {/* Decorative backdrop */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-300/40 dark:bg-amber-500/15 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-violet-300/40 dark:bg-violet-500/15 blur-3xl" />
        </div>

        <div className="relative px-7 py-8">
          {/* Founding Host badge */}
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="flex justify-center mb-5"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-gradient-to-r from-amber-200 via-rose-200 to-violet-200 text-zinc-900 shadow-sm">
              <Crown className="h-3 w-3" />
              Founding Host · Beta
            </span>
          </motion.div>

          {/* Title */}
          <motion.h2
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="font-display text-3xl md:text-4xl tracking-tight text-center mb-3"
          >
            🎉 PRO Beta Activated
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="text-center text-sm md:text-base text-muted-foreground mb-6 leading-relaxed max-w-sm mx-auto"
          >
            You have been approved as a Founding Host and now have FREE PRO access for 30 days.
          </motion.p>

          {/* Feature checklist */}
          <motion.ul
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="grid grid-cols-2 gap-x-4 gap-y-2 max-w-sm mx-auto mb-7 text-sm"
          >
            {[
              'AI Concierge',
              'Up to 5 properties',
              'Local recommendations',
              'Multilingual',
              'Analytics',
              'Priority support',
            ].map((f, i) => (
              <li key={i} className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">{f}</span>
              </li>
            ))}
          </motion.ul>

          {/* Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="flex flex-col sm:flex-row gap-2 justify-center"
          >
            <Button
              onClick={() => { onCreateProperty?.(); onClose?.() }}
              className="rounded-full h-11 px-5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Create Property
            </Button>
            <Button
              variant="outline"
              onClick={() => { onExploreFeatures?.(); onClose?.() }}
              className="rounded-full h-11 px-5 border-zinc-300 dark:border-zinc-700 bg-white/60 dark:bg-zinc-800/50 backdrop-blur"
            >
              <Sparkles className="h-4 w-4 mr-1.5" />
              Explore PRO Features
            </Button>
          </motion.div>

          <p className="text-[11px] text-center text-muted-foreground mt-5">
            Trial expires in 30 days. We'll notify you before that.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
