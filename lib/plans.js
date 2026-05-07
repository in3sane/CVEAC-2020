// Single source of truth for plan limits — used by both backend and frontend.
// FREE is the default for new signups. Only admin can upgrade.

export const PLAN_LIMITS = {
  FREE: {
    label: 'Free',
    maxProperties: 1,
    maxRecsPerCategory: 5,
    maxPhotosPerProperty: 3,
    aiConcierge: false,
    analytics: false,
    aiSuggest: false,
    multilingual: false,        // Guest page only shows English
    supabaseUpload: false,      // Fall back to base64 (still works, just stored in DB)
    customBranding: false,
  },
  PRO: {
    label: 'Pro',
    maxProperties: Infinity,
    maxRecsPerCategory: Infinity,
    maxPhotosPerProperty: Infinity,
    aiConcierge: true,
    analytics: true,
    aiSuggest: true,
    multilingual: true,
    supabaseUpload: true,
    customBranding: false,
  },
  PREMIUM: {
    label: 'Premium',
    maxProperties: Infinity,
    maxRecsPerCategory: Infinity,
    maxPhotosPerProperty: Infinity,
    aiConcierge: true,
    analytics: true,
    aiSuggest: true,
    multilingual: true,
    supabaseUpload: true,
    customBranding: true,
  },
}

export function getLimits(plan) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.FREE
}

export function isAtLeast(plan, target) {
  const order = ['FREE', 'PRO', 'PREMIUM']
  return order.indexOf(plan || 'FREE') >= order.indexOf(target)
}

export function planName(plan) {
  return getLimits(plan).label
}
