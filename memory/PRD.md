# OpisAI – AI generator oglasa (PRD)

## Overview
Mobile Expo app that generates Croatian sales descriptions using OpenAI GPT-4o for 5 ad types: Marketplace product, Apartment, Booking.com, Airbnb, Car ad.

## Stack
- Frontend: Expo Router, React Native (TypeScript)
- Backend: FastAPI + MongoDB (motor)
- AI: GPT-4o via `emergentintegrations` (Emergent Universal LLM Key)
- Identity: device_id stored in AsyncStorage (auth to be added later)

## Screens (file-based routing)
- `app/index.tsx` – Home (ad type, title, multiline details w/ char counter, style, Generiraj opis)
- `app/result.tsx` – Result (text card + Kopiraj tekst / Generiraj novi / Nazad)
- `app/history.tsx` – Last 5 generated descriptions per device

## API Endpoints
- `POST /api/generate` – {device_id, ad_type, style, title, details} → {text, item, usage}
- `GET /api/usage/{device_id}` – returns count, free_limit (5), is_premium, remaining
- `GET /api/history/{device_id}` – last 5 descriptions
- `POST /api/unlock-premium/{device_id}` – **MOCKED** in-app purchase (Stripe/PayPal to be added)

## Monetization
- 5 free generations per device
- Paywall popup after 5: 2.99€ unlock (currently MOCKED – activates premium flag)
- Real Stripe + PayPal integration scheduled for next iteration

## MongoDB Collections
- `opisai_users` – {device_id, count, is_premium, created_at}
- `opisai_history` – {id, device_id, ad_type, style, title, details, text, created_at} (auto-trimmed to last 5 per device)

## Env
- `EMERGENT_LLM_KEY` (set in /app/backend/.env)
- `FREE_LIMIT=5`

## Future Enhancements
- Real payments: Stripe + PayPal (user requested, deferred)
- Auth: Google login or JWT (user requested, deferred)
- Share buttons (direct to Marketplace/Njuškalo/Booking)
- AI-generated cover image for the ad (cross-sell)
