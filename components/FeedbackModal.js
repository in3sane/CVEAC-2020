'use client'

import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import {
  MessageCircle, Send, X, Loader2, Image as ImageIcon, Sparkles, Check, Camera, Trash2,
} from 'lucide-react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import api from '@/lib/api'

/**
 * Beta feedback modal for host dashboard.
 * Three short questions + optional screenshot upload (compressed to JPEG).
 */
export default function FeedbackModal({ open, onClose, token }) {
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [form, setForm] = useState({ likes: '', confusing: '', wishlist: '' })
  const [screenshot, setScreenshot] = useState(null) // dataURL
  const fileRef = useRef(null)

  const reset = () => {
    setDone(false)
    setForm({ likes: '', confusing: '', wishlist: '' })
    setScreenshot(null)
  }

  const handleClose = () => {
    onClose()
    setTimeout(reset, 220)
  }

  const handleFile = (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      return toast.error('Please pick an image file')
    }
    const reader = new FileReader()
    reader.onload = () => {
      // Compress to max 1280px JPEG @ 0.7 to keep payload small
      const img = new window.Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const max = 1280
        const ratio = Math.min(max / img.width, max / img.height, 1)
        canvas.width = Math.round(img.width * ratio)
        canvas.height = Math.round(img.height * ratio)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        setScreenshot(canvas.toDataURL('image/jpeg', 0.7))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.likes.trim() && !form.confusing.trim() && !form.wishlist.trim()) {
      return toast.error('Please answer at least one question')
    }
    setSubmitting(true)
    try {
      await api('feedback', {
        method: 'POST',
        token,
        body: { ...form, screenshot },
      })
      setDone(true)
      toast.success('Thanks! Your feedback has been sent.')
    } catch (err) {
      toast.error(err?.message || 'Could not send feedback')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-lg rounded-3xl p-0 overflow-hidden max-h-[92vh] overflow-y-auto">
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
                  <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
                    <MessageCircle className="h-4 w-4 text-white" />
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Beta feedback
                  </span>
                </div>
                <DialogTitle className="font-display text-2xl tracking-tight">
                  Help shape StayPilot
                </DialogTitle>
                <DialogDescription className="text-sm mt-1">
                  Three quick questions — answer any or all. Your feedback goes straight to the team.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={submit} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-emerald-500" />
                    What do you like?
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.likes}
                    onChange={(e) => setForm({ ...form, likes: e.target.value })}
                    placeholder="e.g. The AI concierge feels magical."
                    className="rounded-xl"
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    What feels confusing?
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.confusing}
                    onChange={(e) => setForm({ ...form, confusing: e.target.value })}
                    placeholder="e.g. I couldn't find where to add a recommendation."
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                    What feature would you want next?
                  </Label>
                  <Textarea
                    rows={2}
                    value={form.wishlist}
                    onChange={(e) => setForm({ ...form, wishlist: e.target.value })}
                    placeholder="e.g. iCal sync with Booking.com."
                    className="rounded-xl"
                  />
                </div>

                {/* Screenshot upload */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Screenshot (optional)</Label>
                  {screenshot ? (
                    <div className="relative rounded-2xl overflow-hidden border bg-muted">
                      <img src={screenshot} alt="Screenshot preview" className="w-full max-h-48 object-contain" />
                      <button
                        type="button"
                        onClick={() => setScreenshot(null)}
                        className="absolute top-2 right-2 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full rounded-2xl border-2 border-dashed py-5 flex flex-col items-center justify-center text-muted-foreground hover:bg-accent/50 transition"
                    >
                      <Camera className="h-5 w-5 mb-1" />
                      <span className="text-xs font-medium">Add a screenshot</span>
                      <span className="text-[10px] opacity-70 mt-0.5">PNG / JPG · auto-compressed</span>
                    </button>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  size="lg"
                  className="w-full rounded-full"
                >
                  {submitting ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Sending…</>
                  ) : (
                    <><Send className="h-4 w-4 mr-2" />Send feedback</>
                  )}
                </Button>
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
              <h3 className="font-display text-2xl tracking-tight">Feedback received 🙏</h3>
              <p className="text-muted-foreground mt-2 max-w-sm mx-auto">
                Thank you for helping us shape StayPilot. We read every message.
              </p>
              <Button onClick={handleClose} className="rounded-full mt-6">Close</Button>
            </motion.div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
