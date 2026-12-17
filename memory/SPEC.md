# L'officina del barbiere — SPEC
Booking app for a barbershop (Italian UI). Client side + staff side.

## Auth & roles
- Emergent-managed Clerk (email + password, email verification). Routes /sign-in, /sign-up.
- Role in Mongo `users.role`: `staff` | `cliente` (default). ADMIN_EMAIL in backend/.env (lofficinadelbarbiere@gmail.com) becomes staff on first verified sign-in. Staff can promote others in Impostazioni → Utenti.
- Clients must complete profile (nome, cognome, telefono) after sign-up before using the app (onboarding screen in RequireAuth).

## Data (Mongo)
- barbers {id, name, title, order} — 2 seeded: barbiere-1 "Titolare", barbiere-2 "Collaboratore" (placeholder names, editable)
- services {id, name, duration_min, price, order} — seeded Taglio 30'/20€, Taglio+Barba 45'/30€, Barba 20'/12€, Taglio bambino 25'/15€ (placeholder)
- settings {key:"hours", days:[{weekday 0=Mon..6, ranges:[{start,end}]}]} — default Tue–Sat 09:00–13:00, 15:00–19:30
- appointments {id, barber_id, barber_name, service_id, service_name, duration_min, price, date, start, end, client_user_id|null, client_name, client_phone, client_email, notes, status confermato|cancellato, created_by, created_at}
- users {user_id, role, env, email, first_name, last_name, phone}
Defaults inserted on backend startup if collections empty (routers/shop.py ensure_defaults). Timezone Europe/Rome (APP_TZ). Slots every 15 min.

## Key flows
- Client: Home (big logo, "Ciao {nome}", services list, hours) → /prenota/:serviceId (2 barbers on top, day nav prev/next + calendar, slots morning/afternoon) → confirm dialog → /appuntamenti (upcoming w/ cancel, history) ; /profilo edit.
- Staff: /staff agenda, 2 columns (one per barber), day nav, tap empty cell → manual appointment, tap appointment → details/call/cancel. /staff/impostazioni: services CRUD, barber names, opening hours, users/roles. Staff landing on "/" is redirected to /staff ("/?vista=cliente" shows client view).

## API (all /api)
GET /shop (public) · GET /me · PUT /me/profile · GET /availability · POST /appointments · GET /appointments/mine · POST /appointments/{id}/cancel
Staff: GET /staff/agenda?date · POST /staff/appointments · POST/PUT/DELETE /staff/services · PUT /staff/barbers/{id} · PUT /staff/hours · GET /staff/users · PATCH /staff/users/{id}/role

## Pending from owner
Logo file, real barber names, real services list and opening hours.
