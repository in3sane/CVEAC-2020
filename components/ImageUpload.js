'use client'

import { useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Upload, X, Loader2, Image as ImageIcon, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'

// Client-side resize using Canvas API
async function optimizeImage(file, maxDim = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new window.Image()
      img.onload = () => {
        let w = img.width, h = img.height
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h)
          w = Math.round(w * ratio)
          h = Math.round(h * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, w, h)
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Canvas blob failed'))
          // pick smaller of original/optimized
          const out = blob.size < file.size
            ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
            : file
          resolve(out)
        }, 'image/jpeg', quality)
      }
      img.onerror = () => reject(new Error('Image load failed'))
      img.src = ev.target.result
    }
    reader.onerror = () => reject(new Error('File read failed'))
    reader.readAsDataURL(file)
  })
}

// Fallback when Supabase not configured: returns base64 data URL
async function toBase64(file, maxDim = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new window.Image()
      img.onload = () => {
        let w = img.width, h = img.height
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h)
          w = Math.round(w * ratio); h = Math.round(h * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        canvas.getContext('2d').drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.onerror = () => reject(new Error('Image load failed'))
      img.src = ev.target.result
    }
    reader.onerror = () => reject(new Error('File read failed'))
    reader.readAsDataURL(file)
  })
}

const VALID_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE = 5 * 1024 * 1024

export default function ImageUpload({ value, onChange, token, prefix = 'rec', aspectRatio = '16/9', label = 'Upload image', compact = false }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [errMsg, setErrMsg] = useState('')

  const validateFile = (file) => {
    if (!VALID_TYPES.includes(file.type)) return 'Only JPG, PNG or WEBP'
    if (file.size > MAX_SIZE) return 'Max size 5MB'
    return null
  }

  const upload = async (file) => {
    const e = validateFile(file)
    if (e) { setErrMsg(e); toast.error(e); return }
    setErrMsg('')
    setUploading(true)
    try {
      const optimized = await optimizeImage(file)
      // Try Supabase via /api/upload first
      const fd = new FormData()
      fd.append('file', optimized)
      fd.append('prefix', prefix)
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: token ? { Authorization: 'Bearer ' + token } : {},
        body: fd,
      })
      if (res.ok) {
        const { publicUrl } = await res.json()
        onChange(publicUrl)
        toast.success('Image uploaded')
        return
      }
      // 503 means Supabase not configured → fallback to base64
      if (res.status === 503) {
        console.warn('[upload] Supabase not configured, using base64 fallback')
        const dataUrl = await toBase64(file)
        onChange(dataUrl)
        toast.success('Image saved')
        return
      }
      const errBody = await res.json().catch(() => ({}))
      throw new Error(errBody.error || 'Upload failed')
    } catch (e) {
      console.error('[upload] error:', e)
      setErrMsg(e.message || 'Upload failed')
      toast.error(e.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const onDrop = useCallback((e) => {
    e.preventDefault(); e.stopPropagation()
    setDragging(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) upload(file)
  }, [token])

  const remove = (e) => {
    e?.stopPropagation()
    onChange('')
    setErrMsg('')
  }

  const trigger = () => !uploading && !value && inputRef.current?.click()
  const replace = (e) => { e.stopPropagation(); inputRef.current?.click() }

  if (value) {
    // Preview state
    return (
      <motion.div layout className="relative group rounded-2xl overflow-hidden border bg-muted" style={{ aspectRatio }}>
        <img src={value} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-2 gap-1.5">
          <button onClick={replace} className="bg-white/90 backdrop-blur text-foreground rounded-full px-3 py-1.5 text-xs font-medium flex items-center gap-1 hover:bg-white">
            <Upload className="h-3 w-3" />Replace
          </button>
          <button onClick={remove} className="bg-white/90 backdrop-blur text-destructive rounded-full p-1.5 hover:bg-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </motion.div>
    )
  }

  // Empty/upload state
  return (
    <motion.div
      layout
      onClick={trigger}
      onDragEnter={(e) => { e.preventDefault(); setDragging(true) }}
      onDragLeave={(e) => { e.preventDefault(); if (e.currentTarget === e.target) setDragging(false) }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      whileHover={{ scale: 1.005 }}
      className={`relative cursor-pointer rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center p-6 ${
        dragging ? 'border-primary bg-primary/5 scale-[1.02]' : errMsg ? 'border-destructive/50' : 'border-border hover:border-foreground/30 hover:bg-accent/40'
      } ${uploading ? 'opacity-80 cursor-wait' : ''}`}
      style={{ aspectRatio }}
    >
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <AnimatePresence mode="wait">
        {uploading ? (
          <motion.div key="up" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Loader2 className="h-7 w-7 mx-auto animate-spin text-muted-foreground" />
            <div className="text-xs text-muted-foreground mt-2">Uploading…</div>
          </motion.div>
        ) : errMsg ? (
          <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <AlertCircle className="h-7 w-7 mx-auto text-destructive" />
            <div className="text-xs text-destructive mt-2 font-medium">{errMsg}</div>
            <div className="text-[11px] text-muted-foreground mt-1">Click to try another</div>
          </motion.div>
        ) : (
          <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
            <motion.div animate={dragging ? { y: -4, scale: 1.1 } : {}} transition={{ type: 'spring', stiffness: 300 }} className="h-12 w-12 rounded-2xl bg-secondary flex items-center justify-center mb-3">
              {dragging ? <Upload className="h-5 w-5 text-primary" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
            </motion.div>
            <div className="font-medium text-sm">{dragging ? 'Drop to upload' : label}</div>
            {!compact && (
              <div className="text-xs text-muted-foreground mt-1">
                Drag & drop or click • JPG, PNG, WEBP • max 5MB
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
