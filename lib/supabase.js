// Server-side Supabase admin client for storage operations.
// Falls back to disabled state if env vars are missing — caller should handle.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const BUCKET = process.env.SUPABASE_BUCKET || 'staypilot-images'

let _client = null
export function isSupabaseConfigured() {
  return Boolean(url && serviceKey)
}

export function getSupabaseAdmin() {
  if (!isSupabaseConfigured()) return null
  if (_client) return _client
  _client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return _client
}

let _bucketReady = false
export async function ensureBucket() {
  const client = getSupabaseAdmin()
  if (!client) return false
  if (_bucketReady) return true
  try {
    const { data: buckets } = await client.storage.listBuckets()
    const exists = buckets?.some(b => b.name === BUCKET)
    if (!exists) {
      const { error } = await client.storage.createBucket(BUCKET, {
        public: true,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        fileSizeLimit: 5 * 1024 * 1024,
      })
      if (error && !String(error.message).toLowerCase().includes('already exists')) {
        console.error('Bucket create error:', error.message)
        return false
      }
    }
    _bucketReady = true
    return true
  } catch (e) {
    console.error('ensureBucket error:', e)
    return false
  }
}

export async function uploadImage(file, prefix = 'rec') {
  const client = getSupabaseAdmin()
  if (!client) return { error: 'Supabase not configured' }
  await ensureBucket()
  const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
  const filename = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const buf = Buffer.from(await file.arrayBuffer())
  const { data, error } = await client.storage.from(BUCKET).upload(filename, buf, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) return { error: error.message }
  const publicUrl = `${url}/storage/v1/object/public/${BUCKET}/${data.path}`
  return { publicUrl, path: data.path }
}

export const SUPABASE_BUCKET = BUCKET
