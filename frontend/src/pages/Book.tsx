import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Clock, Loader2, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import DayNav from "@/components/DayNav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg, euro, longDate, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment, Availability, BookingIn } from "@/lib/types";

export default function Book() {
  const { serviceId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const shop = useShop();
  const service = shop.data?.services.find((s) => s.id === serviceId);
  const [barberId, setBarberId] = useState<string>("");
  const [date, setDate] = useState<string>("");
  const [slot, setSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const today = shop.data?.today ?? "";
  const activeBarber = barberId || shop.data?.barbers[0]?.id || "";
  const activeDate = date || today;
  const barber = shop.data?.barbers.find((b) => b.id === activeBarber);

  const avail = useQuery({
    queryKey: ["availability", serviceId, activeBarber, activeDate],
    queryFn: () =>
      apiGet<Availability>(`/availability?service_id=${serviceId}&barber_id=${activeBarber}&date=${activeDate}`),
    enabled: !!serviceId && !!activeBarber && !!activeDate,
  });

  const book = useMutation({
    mutationFn: (body: BookingIn) => apiPost<Appointment>("/appointments", body),
    onSuccess: async (a) => {
      toast.success(`Prenotato! ${longDate(a.date)} alle ${a.start}`);
      void qc.invalidateQueries({ queryKey: ["availability"] });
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
  const morning = slots.filter((s) => s < "13:30");
  const afternoon = slots.filter((s) => s >= "13:30");

  return (
    <ClientLayout>
      <div className="py-5">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="book-back-link">
          <ArrowLeft className="size-4" /> Servizi
        </Link>
        {shop.isPending && <div className="mt-4 h-16 animate-pulse rounded-xl bg-muted" />}
        {shop.data && !service && <p className="mt-6 text-sm text-muted-foreground" data-testid="book-service-missing">Servizio non trovato.</p>}
        {service && (
          <div className="mt-3 flex items-end justify-between gap-4 animate-rise" data-testid="book-service-summary">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Prenota</p>
              <h1 className="text-2xl font-semibold" data-testid="book-service-name">{service.name}</h1>
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground tnum"><Clock className="size-3.5" />{service.duration_min} min</p>
            </div>
            <span className="text-2xl font-semibold tnum">{euro(service.price)}</span>
          </div>
        )}
      </div>

      {service && shop.data && (
        <>
          <section className="mb-5" data-testid="barber-selector">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Scegli il barbiere</p>
            <div className="grid grid-cols-2 gap-3">
              {shop.data.barbers.map((b, i) => {
                const active = b.id === activeBarber;
                return (
                  <button key={b.id} type="button" data-testid={`barber-option-${b.id}`} aria-pressed={active}
                    onClick={() => { setBarberId(b.id); setSlot(null); }}
                    className={cn("relative flex flex-col items-center gap-2 rounded-xl border-2 bg-card px-3 py-4 transition-[border-color,background-color] duration-150",
                      active ? "border-primary bg-primary-container/50" : "border-border hover:border-primary/40")}>
                    {active && <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-3" /></span>}
                    <span className={cn("grid size-14 place-items-center rounded-full text-xl font-bold",
                      active ? "bg-primary text-primary-foreground" : "bg-surface-container text-foreground")}>
                      {b.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="text-center">
                      <span className="block font-semibold leading-tight">{b.name}</span>
                      <span className="block text-xs text-muted-foreground">Poltrona {i + 1}{b.title && b.title !== b.name ? ` · ${b.title}` : ""}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mb-4">
            <DayNav date={activeDate} today={today} minDate={today} onChange={(d) => { setDate(d); setSlot(null); }} />
          </section>

          <section data-testid="slots-section" className="min-h-40">
            {avail.isPending && (
              <div className="grid grid-cols-4 gap-2">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-11 animate-pulse rounded-lg bg-muted" />)}</div>
            )}
            {avail.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Orari non disponibili al momento.</p>}
            {avail.data && avail.data.closed && (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="slots-closed">
                Siamo chiusi in questo giorno. Prova il giorno successivo.
              </p>
            )}
            {avail.data && !avail.data.closed && slots.length === 0 && (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="slots-empty">
                Nessun orario libero con {barber?.name}. Prova un altro giorno o l'altro barbiere.
              </p>
            )}
            {[{ label: "Mattina", icon: Sun, items: morning }, { label: "Pomeriggio", icon: Moon, items: afternoon }].map((g) =>
              g.items.length ? (
                <div key={g.label} className="mb-5">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><g.icon className="size-3.5" />{g.label}</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {g.items.map((s) => (
                      <button key={s} type="button" data-testid={`slot-${s.replace(":", "")}`} onClick={() => setSlot(s)}
                        className="h-11 rounded-lg border bg-card text-sm font-semibold tnum transition-[border-color,background-color,color] duration-150 hover:border-primary hover:bg-primary hover:text-primary-foreground">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
          </section>
        </>
      )}

      <Dialog open={!!slot} onOpenChange={(o) => !o && setSlot(null)}>
        <DialogContent data-testid="booking-confirm-dialog">
          <DialogHeader>
            <DialogTitle>Confermi la prenotazione?</DialogTitle>
            <DialogDescription>Controlla i dettagli prima di confermare.</DialogDescription>
          </DialogHeader>
          {service && slot && (
            <dl className="divide-y rounded-lg border text-sm" data-testid="booking-summary">
              {[["Servizio", service.name], ["Barbiere", barber?.name ?? ""], ["Giorno", longDate(activeDate)], ["Orario", slot], ["Prezzo", euro(service.price)]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium capitalize tnum">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <Textarea placeholder="Note per il barbiere (facoltativo)" value={notes} maxLength={200}
            onChange={(e) => setNotes(e.target.value)} data-testid="booking-notes-input" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSlot(null)} data-testid="booking-cancel-button">Indietro</Button>
            <Button size="lg" disabled={book.isPending} data-testid="booking-confirm-button"
              onClick={() => slot && book.mutate({ service_id: serviceId, barber_id: activeBarber, date: activeDate, start: slot, notes })}>
              {book.isPending && <Loader2 className="animate-spin" />}
              Conferma prenotazione
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ClientLayout>
  );
}
