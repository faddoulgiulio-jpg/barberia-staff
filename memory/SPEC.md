# L'officina del barbiere — SPEC
Booking app for a barbershop (Italian UI, dark black + gold theme, font Outfit). Client side + staff side.

## Auth & roles
- Emergent-managed Clerk (email + password, email verification). Routes /sign-in, /sign-up (support ?redirect_url=).
- Guests can browse: home, services, booking screen with free slots (/api/shop and /api/availability are public). Confirming a booking requires sign-up.
- Role in Mongo `users.role`: `staff` | `cliente` (default). ADMIN_EMAIL in backend/.env (lofficinadelbarbiere@gmail.com) becomes staff on first verified sign-in. Staff promote others in Impostazioni → Staff.
- Signed-in clients must complete profile (nome, cognome, telefono) — onboarding screen in Gate (components/auth/RequireAuth.tsx).
- Blocked clients (`users.blocked`) cannot book (403); blocked emails stored in `blocked_emails` so re-signup stays blocked.
- Account deletion: client self (DELETE /api/me) or staff (DELETE /api/staff/clients/{id}): cancels future bookings, anonymises history, deletes messages, user doc and the Clerk user.

## Data (Mongo)
- barbers: barbiere-1 Giulio (Titolare), barbiere-2 Piergiorgio (Collaboratore)
- services {id,name,duration_min (multiple of 15),price,order,loyalty_eligible,color}: Taglio 45'/18€ (premio), Taglio Bimbo 45'/15€, Taglio e Barba 60'/27€, Barba Modellata 15'/8€, Barba Tradizionale 30'/10€ (duration assumed)
- settings: key "hours" {days:[{weekday 0=Mon, ranges}]} default Tue–Sat 09–13, 15–19:30; key "contacts" {address, phone, instagram, whatsapp}
- appointments {..., status confermato|cancellato|assente, reward bool, color, price}
- users {user_id, role, env, email, first_name, last_name, phone, blocked, stamp_adjust, messages_seen_at}
- messages {id, to_user_id|null (=all), to_name, title, body, sent_by, created_at}
- media {id, kind photo|logo, storage_path, content_type, is_deleted} — Emergent object storage; public GET /api/media/{id}
Slots every 15 min, TZ Europe/Rome.

## Loyalty (derived, routers/shop.py stamp_balances)
stamps = completed visits (confermato, end passed, non-reward) + stamp_adjust − 10 × reward bookings (non-cancelled). At ≥10 stamps the next booking of a loyalty_eligible service is priced €10 (reward=True) automatically, then the card restarts. Staff can mark "Non presentato" (no stamp) and ±1 stamps manually.

## Key flows
- Client: Home (photo banner auto-rotating + logo + "Ciao nome" + bell w/ unread, services list) → /prenota/:id (2 barbers, 5-day strip + calendar, slots) → confirm → /appuntamenti. Bottom nav: Home, Prenotazioni, + (service sheet), Tessera, Info. /profilo (edit, logout, delete account), /messaggi.
- Staff: /staff agenda (2 columns, 15' grid, colored blocks by service, tap empty cell → new appt for app client or walk-in, tap appt → no-show/cancel/call), /staff/clienti (search, stamps ±, message, block, delete), /staff/messaggi (to all or one), /staff/impostazioni (Servizi, Foto e logo, Barbieri, Orari, Contatti, Staff roles). Staff on "/" redirect to /staff ("/?vista=cliente" shows client view).
EOF