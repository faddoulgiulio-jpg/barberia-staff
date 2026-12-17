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
## Recurring, cancellation, notifications (v3)
- Booking (client POST /api/appointments, staff POST /api/staff/appointments) accepts repeat_every_days (7|14|21|28) + repeat_count (total, ≤12); returns BookingResult {appointments, skipped}. Later dates that are taken/closed are skipped. series_id groups them; POST /api/appointments/{id}/cancel?series=true cancels it + later ones. Cancel returns list[Appointment].
- Clients may cancel only ≥2h before start (400 otherwise); staff always.
- Staff notices: db.notifications on client booking/cancel; GET /api/staff/notifications, POST /api/staff/notifications/read; bell in StaffLayout.
- Web push (PWA: public/sw.js + manifest.webmanifest; VAPID keys in backend/.env; pywebpush). POST /api/push/subscribe. Staff get push on book/cancel, clients get push reminders and staff-cancellations. iPhone needs "Aggiungi alla schermata Home" first.
- Reminders: .emergent/crons.yml every 15 min → POST /api/cron/reminders (Bearer WEBHOOK_CRON_SECRET) → email (Emergent managed) + push: "day" when start within 24h (only if booked >24h ahead), "soon" within 45 min (flags reminder_day_sent / reminder_soon_sent).
- Staff on "/" now see the client app (button "Vai all'agenda staff" in banner); StaffLayout has "App cliente" link.

## Notifiche (v3) — pannello, lista d'attesa, app nativa
- **Pannello Impostazioni → Notifiche (staff)**: 8 notifiche, ognuna con ON/OFF, titolo/testo modificabili con variabili
  `{nome} {cliente} {servizio} {barbiere} {giorno} {ora} {prima} {azione}` e "Invia notifica di test" (va ai dispositivi dello staff che la invia).
  Chiavi: booking_staff, cancel_staff (apre /staff?data=giorno), move_staff, reminder_day (offset min 120–4320, default 1440),
  reminder_soon (10–180, default 30), waitlist_client, client_change (staff sposta/annulla → cliente), client_confirm (OFF di default).
  Salvate in `settings` con key `notif:<key>`. API: GET/PUT /api/staff/notification-settings[/{key}], POST …/{key}/test.
- **Promemoria**: cron `.emergent/crons.yml` ogni 5 min → POST /api/cron/reminders. Flag `reminder_day_sent/reminder_soon_sent`
  azzerati quando l'appuntamento è spostato (si rigenerano col nuovo orario); gli annullati non vengono mai presi. Anche email.
- **Spostamento cliente**: POST /api/appointments/{id}/reschedule {barber_id,date,start} fino a 2 ore prima (staff sempre).
  /api/availability accetta `exclude=<id>` per mostrare libero l'orario dell'appuntamento che si sposta.
- **Lista d'attesa** (/avvisami, collezione `waitlist`, soft delete `is_deleted`): giorni (date o giorni settimana), fascia da/a,
  servizio e barbiere facoltativi. CRUD /api/waitlist[/mine|/{id}]. Quando un posto si libera (annullamento o spostamento)
  `routers/waitlist.match_freed` avvisa SUBITO tutti i clienti compatibili (vince chi prenota prima), una sola volta per slot
  (`notified`), link `/prenota/{service}?data=&barbiere=&ora=` che apre direttamente la conferma.
- **Push**: web push (VAPID, `push_subs`) + nativa iOS/Android tramite relay Emergent (`lib/native_push.py`, `EMERGENT_PUSH_KEY`
  placeholder finché non si pubblica). Token nativi in `push_devices` {device_token, user_id, role staff|cliente, platform};
  POST /api/push/native (ad ogni apertura app), POST /api/push/native/unregister (al logout, da `endSession`).
  Si invia solo a utenti con almeno un dispositivo registrato.
- **Banner** PushCard: visibile solo finché il permesso non è concesso; dopo `push-banner-done` in localStorage non torna più.
  Interruttore permanente PushToggle in Profilo/Info (clienti) e Impostazioni → Notifiche (staff).
- **App nativa** `/app/mobile` (Expo SDK 58): guscio WebView che carica EXPO_PUBLIC_WEB_URL (mobile/.env) + expo-notifications.
  Bridge in `frontend/src/lib/native.ts` (window.__NATIVE__, evento "native-state", postMessage push-request/push-state/open-settings).
  android.package = it.lofficinadelbarbiere.app; `mobile/google-services.json` presente (progetto Firebase l-officina-del-barbiere-6dff2, package verificato).
  EXPO_PUBLIC_WEB_URL = https://barberia-staff.emergent.host (produzione). iOS: niente GoogleService-Info.plist (APNs con chiave .p8 sulla schermata build); login solo email → Sign in with Apple non obbligatorio.
- **Dove si trovano gli Avvisi**: cliente → Info (sezione "Impostazioni") → "Avvisi · posti liberi" (/avvisami), anche da Profilo e
  Prenotazioni; staff → Impostazioni, prima scheda "Avvisi" (/staff/impostazioni?tab=avvisi), link anche dalla campanella.
- **Banner posti esauriti** in /prenota/:id: giorno pieno → banner "Avvisami se si libera un posto" (data, barbiere, servizio,
  tutto il giorno); solo mattina o solo pomeriggio pieni → banner per quella fascia. Apre /avvisami?nuovo=1&data=&da=&a=&servizio=&barbiere=
  con il modulo già compilato.
- **Navigazione libera (v4)**: tutte le pagine pubbliche si aprono senza account e senza obbligo di completare il profilo.
  Pagine personali (/appuntamenti, /tessera, /messaggi, /profilo, /avvisami) per gli ospiti mostrano un invito ad accedere
  DENTRO l'app (barra in basso visibile). Nome/cognome/telefono vengono chiesti nel dialog di conferma prenotazione.
- **Banner notifiche**: sparisce subito appena il permesso è concesso (pulsante, finestra di sistema o impostazioni), anche
  senza ricaricare (eventi native-state, permissions change, visibilitychange); poi non torna più.
- **Elimina account**: riquadro rosso in Profilo con conferma scrivendo ELIMINA; voce "Elimina account" anche in Info → Impostazioni
  (/profilo?elimina=1 apre direttamente la conferma).
- Banner "Avvisami" SOLO nella schermata prenotazione: sotto gli orari del giorno scelto (sempre), al posto degli orari se il giorno è pieno, e per una fascia piena (non per fasce già passate oggi). Rimosso dalla Home.

## Ferie, chiusure e pause (v5)
- Collezione `closures` {id, barber_id|null (= tutta la barberia), date_from, date_to (compreso), start/end|null (= giorno intero),
  reason, is_deleted}. API staff: GET/POST /api/staff/closures, DELETE /api/staff/closures/{id} (soft delete).
- `compute_slots` esclude i blocchi: giorno intero → giorno chiuso (Availability.closed_reason = motivo), fascia → orari occupati.
  Di conseguenza niente prenotazioni clienti e niente avvisi lista d'attesa in quei periodi. Lo staff può comunque inserire a mano.
- Appuntamenti già presi NON vengono toccati: arrivano come `conflicts` (in risposta alla creazione e nella lista) e lo staff
  decide se annullarli (il cliente riceve la notifica "client_change") o tenerli.
- UI: Impostazioni → "Ferie e pause" (/staff/impostazioni?tab=ferie); Agenda → pulsante "Blocca" (giorno già impostato),
  blocchi tratteggiati nelle colonne e riepilogo sopra la griglia.

## v6 — messaggi notificati, spostamento staff, WhatsApp, email accesso
- Messaggio staff → push "message_client" (modificabile nel pannello, variabili {titolo} {testo}) al cliente o a tutti i clienti
  (role cliente, non bloccati, IN_ENV); in-app: campanella con badge non letti nell'header di ClientLayout → /messaggi.
- Agenda staff: tieni premuto 0,45 s un appuntamento e trascina su/giù (scatti 15 min, anteprima orario, conferma al rilascio;
  uno swipe veloce scorre e non sposta). Dettaglio → "Sposta appuntamento" (RescheduleDialog staff: barbiere, giorno, orari liberi).
  Entrambi usano POST /api/appointments/{id}/reschedule → azzera i flag promemoria (rigenerati), notifica "client_change" al cliente.
- WhatsApp: components/WhatsAppButton + lib/whatsapp.ts (numeri italiani senza prefisso → +39) nel dettaglio appuntamento e nella scheda cliente.
- Login email = Clerk (non il nostro emailer). Schermate accesso/registrazione: avviso Spam + "Reinvia email" di Clerk (timer 30 s).
- CRON: in produzione le cron più frequenti di 15 minuti vengono scartate → reminders ora "*/15 * * * *"; promemoria "poco prima"
  minimo 15 minuti (offset_range [15,180]); può arrivare fino a 15 minuti dopo l'orario impostato.

## v7 — chat a due vie con push
- Cliente scrive allo staff: POST /api/messages {body} (to_user_id "__staff__", from_role "cliente"). GET /api/messages = chat del
  cliente (messaggi della barberia a lui o a tutti + i suoi). Staff: GET /api/staff/messages (inviati + ricevuti), risponde con
  POST /api/staff/messages {to_user_id}. Messaggi con from_role/from_user_id/from_name.
- Ogni messaggio salvato → push immediata al destinatario (mai a chi scrive): "message_client" (titolo "Nuovo messaggio da
  L'officina del barbiere", testo = anteprima, apre /messaggi) e "message_staff" ("Nuovo messaggio da {cliente}", apre
  /staff/messaggi), entrambe con ON/OFF nel pannello Avvisi. Messaggio cliente → anche avviso "messaggio" nella campanella staff.
- Non letti: /api/me.unread (staff conta la casella "__staff__"); badge su nav Messaggi staff e campanella cliente.
