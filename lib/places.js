// Google Places API (NEW v1) integration for verified, real business data.
// Docs: https://developers.google.com/maps/documentation/places/web-service/text-search

const KEY = process.env.GOOGLE_PLACES_API_KEY
const BASE = 'https://places.googleapis.com/v1'

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.rating',
  'places.userRatingCount',
  'places.websiteUri',
  'places.photos',
  'places.editorialSummary',
  'places.location',
  'places.googleMapsUri',
  'places.primaryTypeDisplayName',
  'places.types',
].join(',')

const QUERY_MAP = {
  restaurants: 'best local restaurants',
  beaches: 'best beaches and lakes for swimming',
  bars: 'best bars and pubs',
  attractions: 'top tourist attractions',
  activities: 'things to do and outdoor activities',
  shops: 'local shops markets boutiques',
  nightlife: 'nightlife clubs and bars open late',
  hiddenGems: 'hidden gems unique local favorites',
}

export function isPlacesConfigured() {
  return Boolean(KEY)
}

export function getPhotoUrl(photoName, maxHeightPx = 800) {
  if (!photoName || !KEY) return ''
  return `${BASE}/${photoName}/media?maxHeightPx=${maxHeightPx}&key=${KEY}`
}

/**
 * Search for verified places near a location.
 * @param {Object} opts
 * @param {string} opts.category - one of QUERY_MAP keys
 * @param {string} opts.locationText - e.g. "Ogulin, Croatia" (used in query)
 * @param {number} [opts.lat]
 * @param {number} [opts.lng]
 * @param {number} [opts.radius] - meters, default 30000 (30 km)
 * @param {number} [opts.count] - max results, default 8
 * @param {string} [opts.languageCode] - default 'en'
 * @returns {Promise<{places: Array, error?: string}>}
 */
export async function searchPlaces({ category, locationText, lat, lng, radius = 30000, count = 8, languageCode = 'en' }) {
  if (!KEY) return { places: [], error: 'GOOGLE_PLACES_API_KEY not configured' }
  const queryBase = QUERY_MAP[category] || category
  const textQuery = locationText ? `${queryBase} near ${locationText}` : queryBase

  const body = {
    textQuery,
    pageSize: Math.min(20, Math.max(count + 2, 5)),
    languageCode,
  }
  // Add locationBias if lat/lng provided — biases results to area
  if (typeof lat === 'number' && typeof lng === 'number') {
    body.locationBias = {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: Math.min(50000, radius),
      },
    }
  }

  try {
    const res = await fetch(`${BASE}/places:searchText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': KEY,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const errText = await res.text()
      console.error('[places] HTTP', res.status, errText.slice(0, 300))
      return { places: [], error: `Places API error ${res.status}` }
    }
    const data = await res.json()
    const raw = data.places || []
    return { places: raw }
  } catch (e) {
    console.error('[places] fetch error', e)
    return { places: [], error: e.message }
  }
}

/**
 * Map a raw Place to our recommendation schema.
 */
export function mapPlaceToRec(place) {
  const photoName = place.photos?.[0]?.name
  const description =
    place.editorialSummary?.text
    || (place.primaryTypeDisplayName?.text
      ? `Popular ${place.primaryTypeDisplayName.text.toLowerCase()}`
      : '')
  return {
    name: place.displayName?.text || '',
    description,
    address: place.formattedAddress || '',
    rating: typeof place.rating === 'number' ? place.rating : null,
    userRatingCount: place.userRatingCount || 0,
    websiteUrl: place.websiteUri || place.googleMapsUri || '',
    imageUrl: photoName ? getPhotoUrl(photoName, 800) : '',
    placeId: place.id,
    googleMapsUri: place.googleMapsUri || '',
    location: place.location ? { lat: place.location.latitude, lng: place.location.longitude } : null,
  }
}
