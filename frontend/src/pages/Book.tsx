import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BellRing, Check, ChevronRight, Gift, Loader2, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import DayStrip from "@/components/DayStrip";
import RepeatPicker from "@/components/RepeatPicker";
import { ProfileForm } from "@/components/auth/RequireAuth";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api";
import { durLabel, errMsg, euro, longDate, shortDate, useMe, useShop, weekdayOf } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Availability, BookingIn, BookingResult, RepeatDays } from "@/lib/types";

export default function Book() {
  const { serviceId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const shop = useShop();
  const me = useMe();
  const service = shop.data?.services.find((s) => s.id === serviceId);
  // ?data=&barbiere=&ora= arrive from the "posto libero" notification: preselect and open that slot.
  const [params] = useSearchParams();
  const wantedTime = params.get("ora");
  const [barberId, setBarberId] = useState(params.get("barbiere") ?? "");
  const [date, setDate] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get("data") ?? "") ? params.get("data")! : "");
  const [slot, setSlot] = useState<string | null>(null);
  const handledLink = useRef(false);
  const [notes, setNotes] = useState("");
  const [repeat, setRepeat] = useState<{ every: RepeatDays | null; count: number }>({ every: null, count: 1 });

  const today = shop.data?.today ?? "";
  const activeBarber = barberId || shop.data?.barbers[0]?.id || "";
  const activeDate = date || today;
  const barber = shop.data?.barbers.find((b) => b.id === activeBarber);
  const closedWeekdays = shop.data?.hours.days.filter((d) => d.ranges.length === 0).map((d) => d.weekday) ?? [];
  const reward = !!(me.data?.reward_ready && service?.loyalty_eligible);
  const price = reward ? (shop.data?.reward_price ?? 10) : (service?.price ?? 0);

  const avail = useQuery({
    queryKey: ["availability", serviceId, activeBarber, activeDate],
    queryFn: () => apiGet<Availability>(`/availability?service_id=${serviceId}&barber_id=${activeBarber}&date=${activeDate}`),
    enabled: !!serviceId && !!activeBarber && !!activeDate,
  });

  const book = useMutation({
    mutationFn: (body: BookingIn) => apiPost<BookingResult>("/appointments", body),
    onSuccess: async (r) => {
      const a = r.appointments[0];
      toast.success(r.appointments.length > 1 ? `Prenotati ${r.appointments.length} appuntamenti, dal ${longDate(a.date)} alle ${a.start}` : `Prenotato! ${longDate(a.date)} alle ${a.start}`);
      if (r.skipped.length) toast.warning(`Date saltate perché occupate o chiuse: ${r.skipped.map(shortDate).join(", ")}`, { duration: 8000 });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      await qc.invalidateQueries({ queryKey: ["appointments"] });
      navigate("/appuntamenti");
    },
    onError: (e) => {
      toast.error(errMsg(e, "Prenotazione non riuscita"));
      setSlot(null);
      void qc.invalidateQueries({ queryKey: ["availability"] });
    },
  });

  const slots = avail.data?.slots ?? [];
  useEffect(() => {
    if (!wantedTime || handledLink.current || !avail.data) return;
    handledLink.current = true;
    if (avail.data.slots.includes(wantedTime)) setSlot(wantedTime);
    else toast.error("Peccato, questo posto è già stato preso. Guarda gli altri orari liberi.");
  }, [wantedTime, avail.data]);
  const groups = [
    { label: "Mattina", icon: Sun, items: slots.filter((s) => s < "13:30") },
    { label: "Pomeriggio", icon: Moon, items: slots.filter((s) => s >= "13:30") },
  ];
  const back = encodeURIComponent(`/prenota/${serviceId}`);
  // Which bands the shop is open in that day, so we only offer an alert where a free spot could appear.
  const dayRanges = shop.data?.hours.days.find((d) => d.weekday === weekdayOf(activeDate))?.ranges ?? [];
  const nowHHMM = new Date().toTimeString().slice(0, 5);
  // A band counts only if the shop is open then and, for today, it hasn't already passed.
  const bandOpen = (from: string, to: string) =>
    dayRanges.some((r) => r.start < to && r.end > from && (activeDate !== today || (r.end < to ? r.end : to) > nowHHMM));
  const BAND = { Mattina: ["08:00", "13:30"], Pomeriggio: ["13:30", "21:00"] } as const;
  const alertUrl = (from: string, to: string) =>
    `/avvisami?nuovo=1&data=${activeDate}&da=${from}&a=${to}&servizio=${serviceId}&barbiere=${activeBarber}`;
  const AlertBanner = ({ label, from, to, testid }: { label: string; from: string; to: string; testid: string }) => (
    <Link to={alertUrl(from, to)} data-testid={testid}
      className="flex items-center gap-3 rounded-2xl border border-primary/50 bg-primary-container px-4 py-3.5 text-left transition-[border-color,transform] duration-150 hover:border-primary active:scale-[0.99] animate-rise">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><BellRing className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-on-primary-container">Avvisami se si libera un posto</span>
        <span className="block text-xs first-letter:uppercase text-foreground/80">{label}</span>
      </span>
      <ChevronRight className="size-4 shrink-0" />
    </Link>
  );

  return (
    <ClientLayout bare>
      <div className="px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
        <Link to="/" className="inline-flex size-11 items-center justify-center rounded-full bg-card transition-colors hover:bg-surface-container" data-testid="book-back-link" aria-label="Indietro">
          <ArrowLeft className="size-5" />
        </Link>
        {shop.isPending && <div className="mt-4 h-16 animate-pulse rounded-xl bg-muted" />}
        {shop.data && !service && <p className="mt-6 text-sm text-muted-foreground" data-testid="book-service-missing">Servizio non trovato.</p>}
        {service && (
          <div className="mt-4 flex items-end justify-between gap-4 animate-rise" data-testid="book-service-summary">
            <div>
              <h1 className="text-2xl font-semibold" data-testid="book-service-name">{service.name}</h1>
              <p className="text-sm text-muted-foreground">{durLabel(service.duration_min)}</p>
            </div>
            <div className="text-right">
              {reward && <p className="text-sm text-muted-foreground line-through tnum">{euro(service.price)}</p>}
              <p className="text-2xl font-semibold text-primary tnum" data-testid="book-price">{euro(price)}</p>
            </div>
          </div>
        )}
        {reward && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-primary-container px-3 py-2 text-sm text-on-primary-container" data-testid="book-reward-note">
            <Gift className="size-4" /> Premio tessera fedeltà applicato
          </p>
        )}
      </div>

      {service && shop.data && (
        <div className="px-5">
          <section className="my-5 grid grid-cols-2 gap-3" data-testid="barber-selector">
            {shop.data.barbers.map((b) => {
              const active = b.id === activeBarber;
              return (
                <button key={b.id} type="button" data-testid={`barber-option-${b.id}`} aria-pressed={active}
                  onClick={() => { setBarberId(b.id); setSlot(null); }}
                  className={cn("relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-[border-color,background-color] duration-150",
                    active ? "border-primary bg-primary-container" : "border-transparent bg-card hover:border-primary/40")}>
                  <span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-lg font-semibold",
                    active ? "bg-primary text-primary-foreground" : "bg-surface-container")}>
                    {b.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{b.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{b.title}</span>
                  </span>
                  {active && <Check className="absolute top-2 right-2 size-4 text-primary" />}
                </button>
              );
            })}
          </section>

          <DayStrip date={activeDate} today={today} minDate={today} closedWeekdays={closedWeekdays}
            onChange={(d) => { setDate(d); setSlot(null); }} />

          <section data-testid="slots-section" className="mt-5 min-h-40">
            {avail.isPending && <div className="grid grid-cols-4 gap-2">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-muted" />)}</div>}
            {avail.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Orari non disponibili al momento.</p>}
            {avail.data?.closed && (
              <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="slots-closed">{avail.data.closed_reason ? `${avail.data.closed_reason}: ${barber?.name ?? ""} non è disponibile in questo giorno.` : "Siamo chiusi in questo giorno."}</p>
            )}
            {avail.data && !avail.data.closed && slots.length === 0 && (
              <div className="space-y-3" data-testid="slots-empty">
                <AlertBanner testid="slots-waitlist-banner" from="08:00" to="21:00"
                  label={`${longDate(activeDate)} con ${barber?.name ?? ""}: ti mandiamo una notifica appena qualcuno disdice`} />
                <p className="text-center text-sm text-muted-foreground">Nessun orario libero con {barber?.name}. Prova un altro giorno o l'altro barbiere.</p>
              </div>
            )}
            {avail.data && !avail.data.closed && slots.length > 0 && groups.filter((g) => !g.items.length && bandOpen(BAND[g.label as keyof typeof BAND][0], BAND[g.label as keyof typeof BAND][1])).map((g) => (
              <div key={`alert-${g.label}`} className="mb-5">
                <AlertBanner testid={`slots-waitlist-banner-${g.label.toLowerCase()}`} from={BAND[g.label as keyof typeof BAND][0]} to={BAND[g.label as keyof typeof BAND][1]}
                  label={`${g.label} pieno ${shortDate(activeDate)} con ${barber?.name ?? ""}: avvisami se si libera`} />
              </div>
            ))}
            {groups.map((g) => g.items.length ? (
              <div key={g.label} className="mb-5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground"><g.icon className="size-3.5" />{g.label}</p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {g.items.map((s) => (
                    <button key={s} type="button" data-testid={`slot-${s.replace(":", "")}`} onClick={() => setSlot(s)}
                      className="h-12 rounded-xl bg-card text-[15px] font-medium tnum transition-[background-color,color] duration-150 hover:bg-primary hover:text-primary-foreground">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null)}
            {avail.data && !avail.data.closed && slots.length > 0 && (
              <AlertBanner testid="slots-waitlist-banner-day" from="08:00" to="21:00"
                label={`Non trovi l'orario che vuoi ${shortDate(activeDate)}? Ti avvisiamo appena si libera`} />
            )}
          </section>
        </div>
      )}

      <Dialog open={!!slot} onOpenChange={(o) => !o && setSlot(null)}>
        <DialogContent data-testid="booking-confirm-dialog">
          {!me.data ? (
            <>
              <DialogHeader>
                <DialogTitle>Registrati per prenotare</DialogTitle>
                <DialogDescription>Ci vuole un minuto: email, nome, cognome e telefono. Poi torni qui e confermi.</DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2">
                <Link to={`/sign-in?redirect_url=${back}`} className={buttonVariants({ variant: "outline" })} data-testid="booking-signin-link">Ho già un account</Link>
                <Link to={`/sign-up?redirect_url=${back}`} className={buttonVariants()} data-testid="booking-signup-link">Registrati</Link>
              </DialogFooter>
            </>
          ) : me.data.role !== "staff" && !me.data.profile_complete ? (
            <>
              <DialogHeader>
                <DialogTitle>Ultimo passo</DialogTitle>
                <DialogDescription>Nome, cognome e telefono servono per confermare l'appuntamento.</DialogDescription>
              </DialogHeader>
              <ProfileForm me={me.data} submitLabel="Continua con la prenotazione" />
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Confermi la prenotazione?</DialogTitle>
                <DialogDescription>Controlla i dettagli prima di confermare.</DialogDescription>
              </DialogHeader>
              {service && slot && (
                <dl className="divide-y rounded-xl border text-sm" data-testid="booking-summary">
                  {[["Servizio", service.name], ["Barbiere", barber?.name ?? ""], ["Giorno", longDate(activeDate)], ["Orario", slot], ["Prezzo", euro(price)]].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="text-right font-medium capitalize tnum">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <Textarea placeholder="Note per il barbiere (facoltativo)" value={notes} maxLength={200}
                onChange={(e) => setNotes(e.target.value)} data-testid="booking-notes-input" />
              <RepeatPicker every={repeat.every} count={repeat.count} onChange={(every, count) => setRepeat({ every, count })} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setSlot(null)} data-testid="booking-cancel-button">Indietro</Button>
                <Button size="lg" disabled={book.isPending || me.data.blocked} data-testid="booking-confirm-button"
                  onClick={() => slot && book.mutate({ service_id: serviceId, barber_id: activeBarber, date: activeDate, start: slot, notes,
                    repeat_every_days: repeat.every, repeat_count: repeat.every ? repeat.count : 1 })}>
                  {book.isPending && <Loader2 className="animate-spin" />}
                  Conferma
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </ClientLayout>
  );
}
