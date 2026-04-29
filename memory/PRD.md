# OpisAI – AI generator oglasa (PRD)

## Overview
Mobile Expo app that generates Croatian sales descriptions using OpenAI GPT-4o for 5 ad types: Marketplace product, Apartment, Booking.com, Airbnb, Car ad.

## Stack
- Frontend: Expo Router, React Native (TypeScript)
- Backend: FastAPI + MongoDB (motor)
- AI: GPT-4o via `emergentintegrations` (Emergent Universal LLM Key)
- Auth: **Emergent-managed Google Login (mandatory)** — sessions stored as 7-day cookie + Bearer token

## Screens (file-based routing)
- `app/login.tsx` – Login screen with "Prijava preko Google-a" (mandatory)
- `app/index.tsx` – Home (ad type, title, multiline details w/ char counter, style, Generiraj opis)
- `app/result.tsx` – Result (text card + Kopiraj tekst / Generiraj novi / Nazad)
- `app/history.tsx` – Last 5 generated descriptions per user
- `app/_layout.tsx` – Root layout: auth gate, OAuth callback handler, auth state pub/sub

## API Endpoints
**Auth**
- `POST /api/auth/session` – exchange Emergent session_id for our session_token; auto-migrates device_id data on first login
- `GET /api/auth/me` – validate cookie/Bearer, return user
- `POST /api/auth/logout` – delete session, clear cookie
- `POST /api/auth/link-device` – manual migration of device_id data into authenticated user

**Core**
- `POST /api/generate` – {device_id|user_id, ad_type, style, title, details} → {text, item, usage}
- `GET /api/usage/{id}` – returns count, free_limit (5), is_premium, remaining
- `GET /api/history/{id}` – last 5 descriptions
- `POST /api/unlock-premium/{id}` – **MOCKED** in-app purchase (Stripe/PayPal pending)

## Identity Model
- Pre-login: `device_id` (AsyncStorage UUID) used as record key
- Post-login: `user_id` (e.g. `user_<uuid12>`) replaces device_id; existing guest data is migrated automatically
- `getIdentity()` helper returns user_id when logged in, otherwise device_id

## Monetization
- 5 free generations per user/device
- Paywall popup after 5: 2.99€ unlock (currently MOCKED – activates premium flag)
- Real Stripe + PayPal integration scheduled

## MongoDB Collections
- `users` – {user_id, email, name, picture, created_at}
- `user_sessions` – {user_id, session_token, expires_at, created_at}
- `opisai_users` – {device_id (key, may be user_id or device UUID), count, is_premium, created_at}
- `opisai_history` – {id, device_id, ad_type, style, title, details, text, created_at} (auto-trimmed to 5)

## Env
- `EMERGENT_LLM_KEY` (set in /app/backend/.env)
- `FREE_LIMIT=5`

## Future Enhancements
- Real payments: Stripe + PayPal (deferred per user request)
- Profile screen with avatar, email, premium badge
- Share buttons (direct to Marketplace/Njuškalo/Booking)
- AI-generated cover image for the ad (cross-sell)
