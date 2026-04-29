# OpisAI – AI generator oglasa (PRD)

## Overview
Mobile Expo app that generates Croatian sales descriptions using OpenAI GPT-4o for 5 ad types: Marketplace product, Apartment, Booking.com, Airbnb, Car ad.

## Stack
- Frontend: Expo Router, React Native (TypeScript)
- Backend: FastAPI + MongoDB (motor)
- AI: GPT-4o via `emergentintegrations` (Emergent Universal LLM Key)
- Auth: **Emergent-managed Google Login (mandatory)** — sessions as 7-day cookie + Bearer token
- Payments: **Stripe + PayPal (sandbox)** — real €2.99 one-time unlock

## Screens
- `app/login.tsx` – Google Login (mandatory)
- `app/index.tsx` – Home (form, paywall trigger, payment-redirect handler)
- `app/result.tsx` – AI description, copy/regenerate/back
- `app/history.tsx` – Last 5 descriptions per user
- `app/profile.tsx` – Avatar, name, email, **Premium ✓ badge** (or upgrade pill), stats (count + remaining), logout
- `app/_layout.tsx` – Auth gate, OAuth callback, auth state pub/sub

## API Endpoints
**Auth**
- `POST /api/auth/session` – exchange Emergent session_id for session_token, auto-migrate device data
- `GET /api/auth/me` – validate session
- `POST /api/auth/logout`
- `POST /api/auth/link-device`

**Core**
- `POST /api/generate` – returns Croatian AI description (GPT-4o)
- `GET /api/usage/{id}` – count, free_limit, is_premium, remaining
- `GET /api/history/{id}` – last 5

**Payments (real)**
- `POST /api/payments/stripe/checkout` – creates Stripe session (server-side €2.99 EUR fixed)
- `GET /api/payments/stripe/status/{session_id}` – polls Stripe with graceful pending fallback; ownership-checked
- `POST /api/webhook/stripe` – idempotent webhook → marks user premium
- `POST /api/payments/paypal/create-order` – sandbox PayPal order
- `POST /api/payments/paypal/capture/{order_id}` – captures + marks premium
- `POST /api/unlock-premium/{user_id}` – auth-gated legacy endpoint

## Identity & Migration
- Pre-login: device_id (AsyncStorage UUID)
- Post-login: user_id replaces device_id; guest data migrated automatically on first sign-in
- Premium status syncs cross-device via user_id

## Monetization
- 5 free generations per user/device
- Paywall: 2.99€ one-time unlock
- 2 payment options: Stripe (card) and PayPal
- Server-side amount enforcement (frontend cannot tamper)
- payment_transactions collection tracks all attempts with idempotent processed flag

## MongoDB Collections
- `users` – {user_id, email, name, picture, created_at}
- `user_sessions` – {user_id, session_token, expires_at}
- `opisai_users` – {device_id, count, is_premium, created_at}
- `opisai_history` – {id, device_id, ad_type, style, title, details, text, created_at} (auto-trimmed to 5)
- `payment_transactions` – {id, provider, session_id, user_id, email, amount, currency, package_id, metadata, status, payment_status, processed, created_at}

## Env
- `EMERGENT_LLM_KEY`, `STRIPE_API_KEY=sk_test_emergent`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE`, `FREE_LIMIT=5`

## Future Enhancements
- PayPal LIVE credentials (currently sandbox)
- Profile screen (avatar, email, premium badge)
- Share opis directly to Marketplace/Njuškalo/Booking
- AI cover image (cross-sell opportunity)
