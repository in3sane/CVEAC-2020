import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { signToken, hashPassword, comparePassword, getAuthUser } from '@/lib/auth';
import { v4 as uuidv4 } from 'uuid';
import { spawn } from 'child_process';
import { uploadImage, isSupabaseConfigured } from '@/lib/supabase';
import { searchPlaces, mapPlaceToRec, isPlacesConfigured } from '@/lib/places';
import { getLimits } from '@/lib/plans';
import { sendBetaApprovalEmail, isEmailConfigured } from '@/lib/email';

// Helpers to fetch user + their plan limits
async function getUserAndLimits(db, userId) {
  const user = await db.collection('users').findOne({ id: userId });
  if (!user) return null;
  const plan = user.plan || 'FREE';
  return { user, plan, limits: getLimits(plan), isAdmin: !!user.is_admin };
}

function planErr(message, requiredPlan = 'PRO') {
  return NextResponse.json({ error: message, code: 'plan_required', requiredPlan }, { status: 402 });
}

function json(data, init = {}) {
  return NextResponse.json(data, init);
}

function err(message, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function slugify(s) {
  return (s || '').toString().toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'property';
}

async function callPython(payload) {
  return new Promise((resolve) => {
    const pythonBin = process.env.PYTHON_BIN || '/root/.venv/bin/python3';
    const py = spawn(pythonBin, ['/app/scripts/ai_concierge.py']);
    let out = '';
    let errOut = '';
    py.stdout.on('data', d => out += d.toString());
    py.stderr.on('data', d => errOut += d.toString());
    py.on('close', () => {
      try {
        const last = out.trim().split('\n').pop();
        const parsed = JSON.parse(last);
        resolve(parsed);
      } catch (e) {
        resolve({ error: 'Failed to parse AI response: ' + (errOut || out) });
      }
    });
    py.stdin.write(JSON.stringify(payload));
    py.stdin.end();
  });
}
const callPythonConcierge = callPython;

async function geocodeAddress(query) {
  if (!query || !query.trim()) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'StayPilot/1.0 (host concierge SaaS)' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.length) return null;
    const it = data[0];
    return {
      lat: parseFloat(it.lat),
      lng: parseFloat(it.lon),
      display: it.display_name,
    };
  } catch { return null; }
}

function defaultRecommendations() {
  return {
    restaurants: [], beaches: [], bars: [], attractions: [],
    activities: [], shops: [], nightlife: [], hiddenGems: [],
  };
}

// Extract translatable strings from a property document into a compact JSON payload.
// Keys mirror the property structure so we can deep-merge the AI's output back.
function buildTranslatablePayload(p) {
  const out = {};
  if (typeof p.description === 'string' && p.description.trim()) out.description = p.description;
  if (typeof p.houseRules === 'string' && p.houseRules.trim()) out.houseRules = p.houseRules;
  if (typeof p.parking === 'string' && p.parking.trim()) out.parking = p.parking;
  if (typeof p.checkIn === 'string' && p.checkIn.trim()) out.checkIn = p.checkIn;
  if (typeof p.checkOut === 'string' && p.checkOut.trim()) out.checkOut = p.checkOut;
  if (Array.isArray(p.appliances) && p.appliances.length) {
    out.appliances = p.appliances.map(a => ({
      title: a?.title || '',
      instructions: a?.instructions || '',
    }));
  }
  if (Array.isArray(p.houseKnowledge) && p.houseKnowledge.length) {
    out.houseKnowledge = p.houseKnowledge.map(k => ({
      title: k?.title || '',
      content: k?.content || '',
    }));
  }
  if (Array.isArray(p.faq) && p.faq.length) {
    out.faq = p.faq.map(f => ({ q: f?.q || '', a: f?.a || '' }));
  }
  if (Array.isArray(p.emergencyContacts) && p.emergencyContacts.length) {
    // translate label only — phone stays
    out.emergencyContacts = p.emergencyContacts.map(c => ({ name: c?.name || '' }));
  }
  if (p.recommendations && typeof p.recommendations === 'object') {
    const recs = {};
    for (const cat of Object.keys(p.recommendations)) {
      const arr = p.recommendations[cat];
      if (!Array.isArray(arr) || arr.length === 0) continue;
      recs[cat] = arr.map(r => ({
        // Keep `name` because business names rarely translate well — but allow AI to localize "Forest Resort" etc.
        name: r?.name || '',
        description: r?.description || '',
      }));
    }
    if (Object.keys(recs).length) out.recommendations = recs;
  }
  return out;
}

export async function GET(request, { params }) {
  const path = (params?.path || []).join('/');
  const db = await getDb();

  try {
    if (path === '' || path === 'health') {
      return json({ ok: true, service: 'StayPilot API' });
    }

    if (path === 'geocode') {
      const url = new URL(request.url);
      const q = url.searchParams.get('q') || '';
      const result = await geocodeAddress(q);
      if (!result) return err('Could not find that address', 404);
      return json(result);
    }

    if (path === 'auth/me') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const user = await db.collection('users').findOne({ id: u.id }, { projection: { password: 0, _id: 0 } });
      if (!user) return err('Unauthorized', 401);
      // Ensure defaults
      user.plan = user.plan || 'FREE';
      user.is_admin = !!user.is_admin;
      // Auto-downgrade expired trials (Founding Host PRO)
      if ((user.plan === 'PRO' || user.plan === 'PREMIUM') && user.trialEndDate && !user.is_admin) {
        const end = new Date(user.trialEndDate).getTime();
        if (Date.now() > end && user.trialActive !== false) {
          const downgradedAt = new Date().toISOString();
          await db.collection('users').updateOne(
            { id: user.id },
            { $set: { plan: 'FREE', trialActive: false, downgradedAt } }
          );
          user.plan = 'FREE';
          user.trialActive = false;
          user.downgradedAt = downgradedAt;
        }
      }
      return json({ user });
    }

    // Public stats for the Founding Hosts beta limit display
    if (path === 'founding-hosts/stats') {
      const FOUNDING_LIMIT = 25;
      const approved = await db.collection('beta_requests').countDocuments({ status: 'APPROVED' });
      return json({
        limit: FOUNDING_LIMIT,
        approved,
        remaining: Math.max(0, FOUNDING_LIMIT - approved),
        full: approved >= FOUNDING_LIMIT,
      });
    }

    // Admin: list feedback entries (with user info + property counts)
    if (path === 'admin/feedback') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const items = await db.collection('feedback').find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(500).toArray();
      const userIds = [...new Set(items.map(f => f.userId).filter(Boolean))];
      const usersInDb = userIds.length
        ? await db.collection('users').find({ id: { $in: userIds } }, { projection: { _id: 0, password: 0 } }).toArray()
        : [];
      const userMap = Object.fromEntries(usersInDb.map(x => [x.id, x]));
      const propCounts = userIds.length
        ? await db.collection('properties').aggregate([
            { $match: { hostId: { $in: userIds } } },
            { $group: { _id: '$hostId', count: { $sum: 1 } } },
          ]).toArray()
        : [];
      const propMap = Object.fromEntries(propCounts.map(p => [p._id, p.count]));
      const enriched = items.map(f => ({
        ...f,
        user: userMap[f.userId] || null,
        propertyCount: propMap[f.userId] || 0,
      }));
      return json({ feedback: enriched, count: enriched.length });
    }

    // Admin: list users (with property counts + search)
    if (path === 'admin/users') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const url = new URL(request.url);
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const filter = q ? { $or: [
        { email: { $regex: q, $options: 'i' } },
        { name: { $regex: q, $options: 'i' } },
      ]} : {};
      const users = await db.collection('users').find(filter, { projection: { password: 0, _id: 0 } }).sort({ createdAt: -1 }).limit(500).toArray();
      // Property counts for all users (single aggregation)
      const counts = await db.collection('properties').aggregate([
        { $group: { _id: '$hostId', count: { $sum: 1 } } },
      ]).toArray();
      const countMap = Object.fromEntries(counts.map(c => [c._id, c.count]));
      const enriched = users.map(u => ({
        ...u,
        plan: u.plan || 'FREE',
        is_admin: !!u.is_admin,
        propertyCount: countMap[u.id] || 0,
      }));
      // Stats
      const stats = {
        total: enriched.length,
        FREE: enriched.filter(x => x.plan === 'FREE').length,
        PRO: enriched.filter(x => x.plan === 'PRO').length,
        PREMIUM: enriched.filter(x => x.plan === 'PREMIUM').length,
        admins: enriched.filter(x => x.is_admin).length,
        totalProperties: counts.reduce((a, c) => a + c.count, 0),
      };
      return json({ users: enriched, stats });
    }

    // Admin: list beta requests
    if (path === 'admin/beta-requests') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const requests = await db.collection('beta_requests').find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(500).toArray();
      return json({ requests, count: requests.length });
    }

    if (path === 'properties') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const items = await db.collection('properties').find({ hostId: u.id }).sort({ createdAt: -1 }).toArray();
      items.forEach(i => delete i._id);
      return json({ properties: items });
    }

    const propMatch = path.match(/^properties\/([^/]+)$/);
    if (propMatch) {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const p = await db.collection('properties').findOne({ id: propMatch[1], hostId: u.id });
      if (!p) return err('Not found', 404);
      delete p._id;
      return json({ property: p });
    }

    const analyticsMatch = path.match(/^analytics\/([^/]+)$/);
    if (analyticsMatch) {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const ctx = await getUserAndLimits(db, u.id);
      if (!ctx) return err('Unauthorized', 401);
      if (!ctx.limits.analytics) {
        return planErr('Analytics are a Pro feature. Upgrade to see scans, AI questions, and trends.', 'PRO');
      }
      const propId = analyticsMatch[1];
      const p = await db.collection('properties').findOne({ id: propId, hostId: u.id });
      if (!p) return err('Not found', 404);
      const events = await db.collection('events').find({ propertyId: propId }).sort({ createdAt: -1 }).limit(500).toArray();
      const counts = events.reduce((acc, e) => { acc[e.type] = (acc[e.type] || 0) + 1; return acc; }, {});
      const last7 = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        last7[key] = 0;
      }
      events.forEach(e => {
        if (e.type !== 'scan') return;
        const k = new Date(e.createdAt).toISOString().slice(0, 10);
        if (k in last7) last7[k]++;
      });
      const topQuestions = events
        .filter(e => e.type === 'concierge_query' && e.meta?.question)
        .slice(0, 8)
        .map(e => ({ q: e.meta.question, at: e.createdAt }));
      return json({ counts, last7Days: last7, totalEvents: events.length, topQuestions });
    }

    const publicMatch = path.match(/^public\/properties\/([^/]+)$/);
    if (publicMatch) {
      const p = await db.collection('properties').findOne({ id: publicMatch[1] });
      if (!p) return err('Not found', 404);
      delete p._id;
      const { hostId, ...safe } = p;
      // Inject host plan capabilities so the guest UI knows what to enable
      const host = await db.collection('users').findOne({ id: hostId });
      const hostLimits = getLimits(host?.plan || 'FREE');
      safe.hostPlan = host?.plan || 'FREE';
      safe.capabilities = {
        aiConcierge: hostLimits.aiConcierge,
        multilingual: hostLimits.multilingual,
      };
      // Don't leak the cached `translations` blob — we expose them on demand via /translate
      delete safe.translations;
      return json({ property: safe });
    }

    // Public translation endpoint — guest fetches host content translated into their language.
    // Caches per-language inside property.translations so we only spend AI tokens once per (property, lang).
    const translateMatch = path.match(/^public\/properties\/([^/]+)\/translate$/);
    if (translateMatch) {
      const propId = translateMatch[1];
      const url = new URL(request.url);
      const lang = (url.searchParams.get('lang') || 'en').toLowerCase().slice(0, 5);
      const SUPPORTED = ['en', 'hr', 'de', 'it', 'fr', 'es'];
      if (!SUPPORTED.includes(lang)) return err('Unsupported language', 400);
      const p = await db.collection('properties').findOne({ id: propId });
      if (!p) return err('Not found', 404);
      // Gate by host plan — only Pro+ has multilingual
      const host = await db.collection('users').findOne({ id: p.hostId });
      const hostLimits = getLimits(host?.plan || 'FREE');
      if (!hostLimits.multilingual) {
        return planErr('Multilingual is a Pro feature for the host of this property.', 'PRO');
      }
      // Cache hit?
      if (p.translations && p.translations[lang]) {
        return json({ lang, translation: p.translations[lang], cached: true });
      }
      // Build payload of translatable text
      const source = buildTranslatablePayload(p);
      // Skip AI call if there's truly nothing to translate
      const hasContent = Object.values(source).some(v => {
        if (typeof v === 'string') return v.trim().length > 0;
        if (Array.isArray(v)) return v.length > 0;
        return false;
      });
      if (!hasContent) {
        return json({ lang, translation: {}, cached: false, empty: true });
      }
      const ai = await callPython({ mode: 'translate', target_lang: lang, source_text: source, model: 'gpt-4o-mini' });
      const translation = ai && ai.translation && typeof ai.translation === 'object' ? ai.translation : {};
      // Cache it
      if (Object.keys(translation).length > 0) {
        await db.collection('properties').updateOne(
          { id: propId },
          { $set: { [`translations.${lang}`]: translation, translatedAt: new Date().toISOString() } }
        );
      }
      return json({ lang, translation, cached: false });
    }

    return err('Route not found: ' + path, 404);
  } catch (e) {
    console.error('GET error', e);
    return err(e.message || 'Server error', 500);
  }
}

export async function POST(request, { params }) {
  const path = (params?.path || []).join('/');
  const db = await getDb();

  try {
    // Image upload endpoint — multipart form data, NOT JSON
    if (path === 'upload') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const ctx = await getUserAndLimits(db, u.id);
      if (!ctx) return err('Unauthorized', 401);
      // FREE plan still uses base64 fallback (frontend handles 503 → base64)
      if (!ctx.limits.supabaseUpload) {
        return json({ error: 'plan_required', message: 'CDN upload requires Pro. Falling back to inline storage.' }, { status: 503 });
      }
      if (!isSupabaseConfigured()) {
        return json({ error: 'supabase_not_configured', message: 'Image upload requires Supabase. Add SUPABASE keys to .env.' }, { status: 503 });
      }
      const form = await request.formData();
      const file = form.get('file');
      if (!file || typeof file === 'string') return err('No file provided', 400);
      const valid = ['image/jpeg', 'image/png', 'image/webp'];
      if (!valid.includes(file.type)) return err('Only JPG, PNG, WEBP allowed', 400);
      const maxSize = 5 * 1024 * 1024;
      if (file.size > maxSize) return err('File exceeds 5MB', 400);
      const result = await uploadImage(file, form.get('prefix') || 'rec');
      if (result.error) return err(result.error, 500);
      return json({ publicUrl: result.publicUrl, path: result.path });
    }

    let body = {};
    try { body = await request.json(); } catch {}

    // Beta access request — public endpoint, anyone can submit. Stored in `beta_requests` collection.
    if (path === 'beta-request') {
      const name = (body.name || '').toString().trim().slice(0, 120);
      const email = (body.email || '').toString().trim().toLowerCase().slice(0, 200);
      const message = (body.message || '').toString().slice(0, 2000);
      const propertiesCount = (body.propertiesCount || body.properties || '').toString().slice(0, 50);
      const propertyType = (body.propertyType || '').toString().trim().slice(0, 60);
      const location = (body.location || '').toString().trim().slice(0, 200);
      const plan = ['PRO', 'PREMIUM'].includes((body.plan || '').toUpperCase()) ? body.plan.toUpperCase() : 'PRO';
      if (!name) return err('Name is required', 400);
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Valid email is required', 400);
      const doc = {
        id: uuidv4(),
        name, email, message, propertiesCount, propertyType, location, plan,
        source: (body.source || 'pricing').toString().slice(0, 60),
        userAgent: (request.headers.get('user-agent') || '').slice(0, 250),
        createdAt: new Date().toISOString(),
        status: 'NEW',
      };
      await db.collection('beta_requests').insertOne(doc);
      delete doc._id;
      return json({ ok: true, request: doc });
    }

    // Beta feedback (auth required — captures host's user id automatically)
    if (path === 'feedback') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me) return err('Unauthorized', 401);
      const likes = (body.likes || '').toString().slice(0, 5000);
      const confusing = (body.confusing || '').toString().slice(0, 5000);
      const wishlist = (body.wishlist || '').toString().slice(0, 5000);
      const screenshot = typeof body.screenshot === 'string' && body.screenshot.startsWith('data:image/')
        ? body.screenshot.slice(0, 4 * 1024 * 1024) // cap ~4MB base64
        : null;
      if (!likes.trim() && !confusing.trim() && !wishlist.trim()) {
        return err('Please answer at least one question', 400);
      }
      const doc = {
        id: uuidv4(),
        userId: me.id,
        userEmail: me.email,
        userName: me.name || '',
        plan: me.plan || 'FREE',
        likes, confusing, wishlist, screenshot,
        createdAt: new Date().toISOString(),
        userAgent: (request.headers.get('user-agent') || '').slice(0, 250),
      };
      await db.collection('feedback').insertOne(doc);
      delete doc._id;
      return json({ ok: true, feedback: { ...doc, screenshot: screenshot ? '[stored]' : null } });
    }

    if (path === 'auth/register') {
      const { email, password, name } = body;
      if (!email || !password) return err('Email and password required');
      const existing = await db.collection('users').findOne({ email: email.toLowerCase() });
      if (existing) return err('Email already registered', 409);
      const id = uuidv4();
      const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      const isAdmin = adminEmails.includes(email.toLowerCase());
      // If there's an APPROVED beta request waiting for this email, auto-activate the trial.
      const pendingBeta = await db.collection('beta_requests').findOne({
        email: email.toLowerCase(), status: 'APPROVED', pendingActivation: true,
      });
      // Invite-only beta gate: block self-signup unless email has an APPROVED beta request,
      // or is on the admin allowlist. Toggle via INVITE_ONLY_BETA env var (default ON).
      const inviteOnly = (process.env.INVITE_ONLY_BETA || 'true').toLowerCase() !== 'false';
      if (inviteOnly && !pendingBeta && !isAdmin) {
        return NextResponse.json({
          error: 'Registration is invite-only during beta. Please request Founding Hosts access first.',
          code: 'invite_only',
        }, { status: 403 });
      }
      const user = {
        id,
        email: email.toLowerCase(),
        name: name || email.split('@')[0],
        password: await hashPassword(password),
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        provider: 'password',
        plan: pendingBeta ? (pendingBeta.plan || 'PRO') : 'FREE',
        is_admin: isAdmin,
      };
      if (pendingBeta) {
        user.foundingHost = true;
        user.trialActive = true;
        user.trialStartDate = pendingBeta.trialStartDate || new Date().toISOString();
        user.trialEndDate = pendingBeta.trialEndDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        user.welcomePending = true;
        user.welcomeShown = false;
      }
      await db.collection('users').insertOne(user);
      if (pendingBeta) {
        await db.collection('beta_requests').updateOne(
          { id: pendingBeta.id },
          { $set: { pendingActivation: false, userId: id, activatedAt: new Date().toISOString() } }
        );
      }
      const token = signToken({ id, email: user.email });
      return json({ token, user: { id, email: user.email, name: user.name, plan: user.plan, is_admin: user.is_admin } });
    }

    if (path === 'auth/login') {
      const { email, password } = body;
      const user = await db.collection('users').findOne({ email: (email || '').toLowerCase() });
      if (!user) return err('Invalid credentials', 401);
      const ok = user.password ? await comparePassword(password, user.password) : false;
      if (!ok) return err('Invalid credentials', 401);
      await db.collection('users').updateOne({ id: user.id }, { $set: { lastLoginAt: new Date().toISOString() } });
      const token = signToken({ id: user.id, email: user.email });
      return json({ token, user: { id: user.id, email: user.email, name: user.name, plan: user.plan || 'FREE', is_admin: !!user.is_admin } });
    }

    if (path === 'auth/google') {
      // Placeholder for Google OAuth — returns instructions if not configured.
      return err('Google OAuth not configured yet. Provide GOOGLE_CLIENT_ID.', 501);
    }

    if (path === 'auth/welcome-shown') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      await db.collection('users').updateOne(
        { id: u.id },
        { $set: { welcomePending: false, welcomeShown: true, welcomeShownAt: new Date().toISOString() } }
      );
      return json({ ok: true });
    }

    if (path === 'properties') {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const ctx = await getUserAndLimits(db, u.id);
      if (!ctx) return err('Unauthorized', 401);
      const existingCount = await db.collection('properties').countDocuments({ hostId: u.id });
      if (existingCount >= ctx.limits.maxProperties) {
        return planErr(`Your ${ctx.plan} plan allows up to ${ctx.limits.maxProperties} ${ctx.limits.maxProperties === 1 ? 'property' : 'properties'}. Upgrade to Pro for unlimited.`, 'PRO');
      }
      const id = uuidv4();
      const slug = slugify(body.name || 'property') + '-' + id.slice(0, 6);
      const property = {
        id,
        slug,
        hostId: u.id,
        name: body.name || 'Untitled property',
        description: body.description || '',
        location: body.location || { address: '', city: '', country: '', lat: null, lng: null },
        photos: body.photos || [],
        wifi: body.wifi || { ssid: '', password: '' },
        checkIn: body.checkIn || '',
        checkOut: body.checkOut || '',
        houseRules: body.houseRules || '',
        parking: body.parking || '',
        appliances: body.appliances || [],
        houseKnowledge: body.houseKnowledge || [],
        emergencyContacts: body.emergencyContacts || [],
        faq: body.faq || [],
        recommendations: body.recommendations || defaultRecommendations(),
        languages: body.languages || ['en'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await db.collection('properties').insertOne(property);
      delete property._id;
      return json({ property });
    }

    const aiSuggestMatch = path.match(/^properties\/([^/]+)\/ai-suggest$/);
    if (aiSuggestMatch) {
      const u = getAuthUser(request);
      if (!u) return err('Unauthorized', 401);
      const ctx = await getUserAndLimits(db, u.id);
      if (!ctx) return err('Unauthorized', 401);
      if (!ctx.limits.aiSuggest) {
        return planErr('AI suggestions are a Pro feature. Upgrade to unlock smart recommendations.', 'PRO');
      }
      const propId = aiSuggestMatch[1];
      const p = await db.collection('properties').findOne({ id: propId, hostId: u.id });
      if (!p) return err('Not found', 404);
      const category = body.category || 'restaurants';
      const count = Math.min(8, Math.max(3, body.count || 6));
      const overrideLoc = body.location || {};
      const merged = {
        address: overrideLoc.address || p.location?.address || '',
        city: overrideLoc.city || p.location?.city || '',
        country: overrideLoc.country || p.location?.country || '',
        lat: overrideLoc.lat ?? p.location?.lat ?? null,
        lng: overrideLoc.lng ?? p.location?.lng ?? null,
      };
      const locationStr = [merged.address, merged.city, merged.country].filter(Boolean).join(', ');
      console.log('[suggest] property:', p.name, 'category:', category, 'location:', locationStr, 'lat/lng:', merged.lat, merged.lng);
      if (!locationStr) {
        return err('Please enter at least the city of your property before requesting suggestions.', 400);
      }

      const existingNames = (p.recommendations?.[category] || []).map(r => (r.name || '').toLowerCase().trim()).filter(Boolean);
      const lang = body.lang || 'en';

      // PRIMARY: Google Places API (verified real businesses with real Google ratings)
      let placesResults = [];
      let usedPlaces = false;
      if (isPlacesConfigured()) {
        const t0 = Date.now();
        // If lat/lng missing, geocode silently
        let lat = merged.lat, lng = merged.lng;
        if ((lat == null || lng == null) && locationStr) {
          try {
            const geoUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(locationStr)}`;
            const geoRes = await fetch(geoUrl, { headers: { 'User-Agent': 'StayPilot/1.0' } });
            if (geoRes.ok) {
              const geo = await geoRes.json();
              if (geo?.[0]) { lat = parseFloat(geo[0].lat); lng = parseFloat(geo[0].lon); }
            }
          } catch {}
        }
        const radius = ['beaches'].includes(category) ? 80000 : 30000; // beaches: 80km radius
        const result = await searchPlaces({ category, locationText: locationStr, lat, lng, radius, count: count + 4, languageCode: lang });
        console.log('[suggest] places took', Date.now() - t0, 'ms, got', result.places.length, 'raw places');
        if (result.error) console.log('[suggest] places error:', result.error);
        const mapped = result.places.map(mapPlaceToRec);
        // Filter: must have name; filter duplicates already in property; sort by rating*log(review_count)
        const score = (r) => {
          const rating = r.rating || 0;
          const cnt = r.userRatingCount || 0;
          return rating * Math.log10(cnt + 10);
        };
        placesResults = mapped
          .filter(r => r.name && !existingNames.includes(r.name.toLowerCase().trim()))
          .sort((a, b) => score(b) - score(a))
          .slice(0, count);
        usedPlaces = placesResults.length > 0;
      }

      if (usedPlaces) {
        return json({
          suggestions: placesResults,
          source: 'google_places',
          debug: { location: locationStr, category, count: placesResults.length },
        });
      }

      // FALLBACK: AI generation (gpt-4o-mini)
      const t0 = Date.now();
      const result = await callPython({ mode: 'suggest', category, location: locationStr, existing: existingNames, count, model: 'gpt-4o-mini' });
      console.log('[suggest] AI fallback took', Date.now() - t0, 'ms, got', (result.suggestions || []).length, 'suggestions');
      if (result.error && (!result.suggestions || result.suggestions.length === 0)) {
        return err('Could not generate suggestions: ' + result.error, 502);
      }
      return json({
        suggestions: result.suggestions || [],
        source: 'ai',
        debug: { location: locationStr, category, count: (result.suggestions || []).length },
      });
    }

    const scanMatch = path.match(/^public\/properties\/([^/]+)\/event$/);
    if (scanMatch) {
      const propertyId = scanMatch[1];
      const p = await db.collection('properties').findOne({ id: propertyId });
      if (!p) return err('Not found', 404);
      const ev = {
        id: uuidv4(),
        propertyId,
        type: body.type || 'view',
        meta: body.meta || {},
        createdAt: new Date().toISOString(),
      };
      await db.collection('events').insertOne(ev);
      return json({ ok: true });
    }

    const conciergeMatch = path.match(/^public\/properties\/([^/]+)\/concierge$/);
    if (conciergeMatch) {
      const propertyId = conciergeMatch[1];
      const p = await db.collection('properties').findOne({ id: propertyId });
      if (!p) return err('Not found', 404);
      // Gate by HOST plan: AI concierge requires Pro+
      const host = await db.collection('users').findOne({ id: p.hostId });
      const hostLimits = getLimits(host?.plan || 'FREE');
      if (!hostLimits.aiConcierge) {
        return planErr('AI concierge is disabled for this property. Host needs to upgrade to Pro.', 'PRO');
      }
      const sessionId = body.sessionId || uuidv4();
      const userMessage = body.message || '';
      const lang = (hostLimits.multilingual ? body.lang : 'en') || 'en';
      if (!userMessage.trim()) return err('Empty message');

      const langNames = { en: 'English', hr: 'Croatian (Hrvatski)', de: 'German (Deutsch)', it: 'Italian (Italiano)', fr: 'French (Français)', es: 'Spanish (Español)' };
      const langName = langNames[lang] || 'English';

      // Retrieve recent history
      const history = await db.collection('chats')
        .find({ sessionId, propertyId })
        .sort({ createdAt: 1 }).limit(20).toArray();

      // Build a rich system prompt from property data
      const recs = p.recommendations || {};
      const recsText = Object.entries(recs).map(([cat, items]) => {
        if (!items || !items.length) return '';
        return `\n${cat}:\n` + items.map(r => `- ${r.name}${r.description ? ': ' + r.description : ''}${r.address ? ' (' + r.address + ')' : ''}`).join('\n');
      }).filter(Boolean).join('\n');

      const systemMessage = `You are the friendly AI concierge for "${p.name}", a vacation rental.

IMPORTANT LANGUAGE RULE: Reply in ${langName} unless the guest writes in a different language (then match theirs).

CRITICAL ACCURACY RULES — read carefully:
1. Use ONLY the host's information provided below. NEVER invent details.
2. If the guest asks something that is NOT in the host info or recommendations, you MUST reply with EXACTLY this fallback in ${langName}:
   "I don't have that information yet. Please contact the host."
   (Translate this fallback to the guest's language naturally.)
3. Do NOT guess prices, distances, hours, names, or instructions that aren't explicitly given.
4. For local recommendations (restaurants, beaches, etc.) you may use the host's curated list below.
5. Stay warm and concise (2-5 sentences). It's better to say "I don't know, please contact the host" than to invent.

═══════════════════════════════════════════
PROPERTY-SPECIFIC INFORMATION (use ONLY this)
═══════════════════════════════════════════
Property name: ${p.name}
Description: ${p.description || 'N/A'}
Location: ${[p.location?.address, p.location?.city, p.location?.country].filter(Boolean).join(', ') || 'N/A'}
WiFi network: ${p.wifi?.ssid || 'N/A'} (password: ${p.wifi?.password || 'N/A'})
Check-in: ${p.checkIn || 'N/A'}
Check-out: ${p.checkOut || 'N/A'}
House rules: ${p.houseRules || 'N/A'}
Parking: ${p.parking || 'N/A'}
Appliances: ${(p.appliances || []).map(a => a.title + ': ' + a.instructions).join(' | ') || 'N/A'}
Emergency contacts: ${(p.emergencyContacts || []).map(c => c.name + ' ' + c.phone).join(', ') || 'N/A'}
FAQ: ${(p.faq || []).map(f => 'Q: ' + f.q + ' A: ' + f.a).join(' | ') || 'N/A'}

HOUSE KNOWLEDGE BASE (host's specific instructions for this property):
${(p.houseKnowledge || []).length === 0 ? '(none provided)' : (p.houseKnowledge || []).map(k => `• [${k.category || 'other'}] ${k.title}: ${k.content}`).join('\n')}

Host's curated local recommendations:${recsText || '\n(none provided)'}
═══════════════════════════════════════════

REMEMBER: If a guest's question can't be answered from the data above, reply in ${langName} with the equivalent of: "I don't have that information yet. Please contact the host." DO NOT make up an answer.`;

      const payload = {
        session_id: sessionId,
        system_message: systemMessage,
        history: history.map(h => ({ role: h.role, content: h.content })),
        user_message: userMessage,
        model: 'gpt-5',
      };

      // Save user message
      await db.collection('chats').insertOne({
        id: uuidv4(), sessionId, propertyId, role: 'user', content: userMessage, createdAt: new Date().toISOString(),
      });

      const result = await callPythonConcierge(payload);
      const answer = result.response || ('Sorry, the concierge is taking a break. ' + (result.error || ''));

      await db.collection('chats').insertOne({
        id: uuidv4(), sessionId, propertyId, role: 'assistant', content: answer, createdAt: new Date().toISOString(),
      });

      // log analytics event
      await db.collection('events').insertOne({
        id: uuidv4(), propertyId, type: 'concierge_query', meta: { question: userMessage.slice(0, 120) }, createdAt: new Date().toISOString(),
      });

      return json({ sessionId, answer });
    }

    return err('Route not found: ' + path, 404);
  } catch (e) {
    console.error('POST error', e);
    return err(e.message || 'Server error', 500);
  }
}

export async function PUT(request, { params }) {
  const path = (params?.path || []).join('/');
  const db = await getDb();

  try {
    const body = await request.json();
    const u = getAuthUser(request);
    if (!u) return err('Unauthorized', 401);

    // Admin: update user plan / admin status / internal notes / trial dates
    const adminUserMatch = path.match(/^admin\/users\/([^/]+)$/);
    if (adminUserMatch) {
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const targetId = adminUserMatch[1];
      const updates = {};
      if (body.plan !== undefined) {
        const allowedPlans = ['FREE', 'PRO', 'PREMIUM'];
        if (!allowedPlans.includes(body.plan)) return err('Invalid plan', 400);
        updates.plan = body.plan;
      }
      if (body.is_admin !== undefined) {
        if (targetId === me.id && body.is_admin === false) return err('You cannot demote yourself', 400);
        updates.is_admin = !!body.is_admin;
      }
      if (body.notes !== undefined) {
        updates.notes = String(body.notes || '').slice(0, 5000);
      }
      // Manual trial activation (admin can set/extend/clear trial dates)
      if (body.trialDays !== undefined) {
        const days = parseInt(body.trialDays, 10);
        if (Number.isNaN(days) || days < 0 || days > 3650) return err('Invalid trial duration', 400);
        if (days === 0) {
          updates.trialStartDate = null;
          updates.trialEndDate = null;
          updates.trialActive = false;
        } else {
          const start = new Date();
          const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
          updates.trialStartDate = start.toISOString();
          updates.trialEndDate = end.toISOString();
          updates.trialActive = true;
        }
      }
      if (Object.keys(updates).length === 0) return err('No updates', 400);
      const r = await db.collection('users').updateOne({ id: targetId }, { $set: updates });
      if (!r.matchedCount) return err('User not found', 404);
      const updated = await db.collection('users').findOne({ id: targetId }, { projection: { password: 0, _id: 0 } });
      return json({ user: updated });
    }

    // Admin: update beta request (status NEW/APPROVED/REJECTED). When APPROVED, upgrade matching user to PRO with 30-day trial.
    const adminBetaMatch = path.match(/^admin\/beta-requests\/([^/]+)$/);
    if (adminBetaMatch) {
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const reqId = adminBetaMatch[1];
      const target = await db.collection('beta_requests').findOne({ id: reqId });
      if (!target) return err('Beta request not found', 404);
      const newStatus = (body.status || '').toString().toUpperCase();
      if (!['NEW', 'APPROVED', 'REJECTED'].includes(newStatus)) return err('Invalid status', 400);
      const setDoc = {
        status: newStatus,
        decidedAt: new Date().toISOString(),
        decidedBy: me.email,
      };
      if (body.adminNotes !== undefined) setDoc.adminNotes = String(body.adminNotes || '').slice(0, 5000);
      let upgraded = null;
      let emailResult = null;
      if (newStatus === 'APPROVED') {
        // Find user by email; if exists upgrade. If not, just mark as approved (will activate when they register).
        const existing = await db.collection('users').findOne({ email: target.email.toLowerCase() });
        const start = new Date();
        const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
        if (existing) {
          await db.collection('users').updateOne(
            { id: existing.id },
            { $set: {
              plan: target.plan || 'PRO',
              trialStartDate: start.toISOString(),
              trialEndDate: end.toISOString(),
              trialActive: true,
              foundingHost: true,
              welcomePending: true,
              welcomeShown: false,
            }}
          );
          upgraded = { id: existing.id, email: existing.email, plan: target.plan || 'PRO' };
          setDoc.userId = existing.id;
        } else {
          // Mark for activation on register — registration handler should pick this up.
          setDoc.pendingActivation = true;
        }
        setDoc.trialStartDate = start.toISOString();
        setDoc.trialEndDate = end.toISOString();

        // Send approval email via Resend (best-effort; status saved either way)
        try {
          const sendRes = await sendBetaApprovalEmail({ to: target.email, name: target.name });
          if (sendRes?.ok) {
            setDoc.emailSentAt = new Date().toISOString();
            setDoc.emailMessageId = sendRes.messageId || null;
            setDoc.emailError = null;
            emailResult = { ok: true, messageId: sendRes.messageId || null };
          } else {
            setDoc.emailSentAt = null;
            setDoc.emailMessageId = null;
            setDoc.emailError = sendRes?.error || 'Unknown email error';
            emailResult = { ok: false, error: setDoc.emailError, skipped: !!sendRes?.skipped };
          }
        } catch (e) {
          setDoc.emailSentAt = null;
          setDoc.emailMessageId = null;
          setDoc.emailError = e?.message || String(e);
          emailResult = { ok: false, error: setDoc.emailError };
        }
      }
      await db.collection('beta_requests').updateOne({ id: reqId }, { $set: setDoc });
      const updated = await db.collection('beta_requests').findOne({ id: reqId }, { projection: { _id: 0 } });
      return json({ request: updated, upgraded, email: emailResult });
    }

    const propMatch = path.match(/^properties\/([^/]+)$/);
    if (propMatch) {
      const id = propMatch[1];
      const existing = await db.collection('properties').findOne({ id, hostId: u.id });
      if (!existing) return err('Not found', 404);
      const ctx = await getUserAndLimits(db, u.id);
      const allowed = ['name', 'description', 'location', 'photos', 'wifi', 'checkIn', 'checkOut', 'houseRules', 'parking', 'appliances', 'houseKnowledge', 'emergencyContacts', 'faq', 'recommendations', 'languages'];
      const updates = { updatedAt: new Date().toISOString() };
      for (const k of allowed) if (k in body) updates[k] = body[k];
      // Cap photos by plan
      if (Array.isArray(updates.photos) && ctx) {
        updates.photos = updates.photos.slice(0, ctx.limits.maxPhotosPerProperty);
      }
      // Cap recommendations per category by plan
      if (updates.recommendations && typeof updates.recommendations === 'object' && ctx) {
        const cap = ctx.limits.maxRecsPerCategory;
        const capped = {};
        for (const cat of Object.keys(updates.recommendations)) {
          const arr = updates.recommendations[cat];
          capped[cat] = Array.isArray(arr) ? arr.slice(0, cap) : arr;
        }
        updates.recommendations = capped;
      }
      await db.collection('properties').updateOne({ id }, { $set: updates, $unset: { translations: '' } });
      const updated = await db.collection('properties').findOne({ id });
      delete updated._id;
      return json({ property: updated });
    }

    return err('Route not found', 404);
  } catch (e) {
    console.error('PUT error', e);
    return err(e.message || 'Server error', 500);
  }
}

export async function DELETE(request, { params }) {
  const path = (params?.path || []).join('/');
  const db = await getDb();
  try {
    const u = getAuthUser(request);
    if (!u) return err('Unauthorized', 401);
    const propMatch = path.match(/^properties\/([^/]+)$/);
    if (propMatch) {
      const id = propMatch[1];
      const r = await db.collection('properties').deleteOne({ id, hostId: u.id });
      if (!r.deletedCount) return err('Not found', 404);
      return json({ ok: true });
    }

    // Admin: delete a user and cascade-delete their data
    const adminUserMatch = path.match(/^admin\/users\/([^/]+)$/);
    if (adminUserMatch) {
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const targetId = adminUserMatch[1];
      if (targetId === me.id) return err('You cannot delete your own account', 400);
      const target = await db.collection('users').findOne({ id: targetId });
      if (!target) return err('User not found', 404);
      // Find all properties owned by user (we'll cascade-delete events too)
      const props = await db.collection('properties').find({ hostId: targetId }, { projection: { id: 1 } }).toArray();
      const propIds = props.map(p => p.id);
      const summary = { propertiesDeleted: 0, eventsDeleted: 0, betaRequestsDeleted: 0 };
      if (propIds.length) {
        const propRes = await db.collection('properties').deleteMany({ hostId: targetId });
        summary.propertiesDeleted = propRes.deletedCount;
        // events collection (if it exists) keyed by propertyId
        if ((await db.listCollections({ name: 'events' }).toArray()).length) {
          const evRes = await db.collection('events').deleteMany({ propertyId: { $in: propIds } });
          summary.eventsDeleted = evRes.deletedCount;
        }
      }
      // Delete beta_requests linked to this user (by userId or email)
      const betaRes = await db.collection('beta_requests').deleteMany({
        $or: [{ userId: targetId }, { email: target.email }],
      });
      summary.betaRequestsDeleted = betaRes.deletedCount;
      // Finally remove the user
      await db.collection('users').deleteOne({ id: targetId });
      return json({ ok: true, deleted: target.email, summary });
    }

    // Admin: delete a beta request
    const adminBetaMatch = path.match(/^admin\/beta-requests\/([^/]+)$/);
    if (adminBetaMatch) {
      const me = await db.collection('users').findOne({ id: u.id });
      if (!me?.is_admin) return err('Forbidden — admin access only', 403);
      const r = await db.collection('beta_requests').deleteOne({ id: adminBetaMatch[1] });
      if (!r.deletedCount) return err('Not found', 404);
      return json({ ok: true });
    }

    return err('Route not found', 404);
  } catch (e) {
    return err(e.message || 'Server error', 500);
  }
}
