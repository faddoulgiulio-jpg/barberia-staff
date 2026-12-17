import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, CalendarClock, CalendarPlus, CalendarX2, Gift, Loader2, Repeat } from "lucide-react";
import { Link } from "react-router-dom";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { downloadIcs, googleCalendarUrl } from "@/lib/calendar";
import { toast } from "sonner";
import RescheduleDialog from "@/components/RescheduleDialog";
import ClientLayout from "@/components/ClientLayout";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg, euro, longDate, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/lib/types";

function AddToCalendar({ a, location }: { a: Appointment; location: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid={`appointment-calendar-button-${a.id}`}
        className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors hover:border-primary hover:text-primary">
        <CalendarPlus className="size-4" /> Aggiungi al calendario
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center">
        <DropdownMenuItem onClick={() => downloadIcs(a, location)} data-testid={`appointment-calendar-ics-${a.id}`}>iPhone / Apple Calendar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.open(googleCalendarUrl(a, location), "_blank", "noopener")} data-testid={`appointment-calendar-google-${a.id}`}>Android / Google Calendar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => downloadIcs(a, location)}>Altro calendario (.ics)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Row({ a, upcoming, nowKey, location = "" }: { a: Appointment; upcoming: boolean; nowKey: string; location?: string }) {
  // nowKey = server "today" + client clock HH:MM; only used to hide the cancel button inside 2 hours
  const tooLate = upcoming && `${a.date} ${a.start}` <= nowKey;
  const qc = useQueryClient();
  const [moving, setMoving] = useState(false);
  const cancel = useMutation({
    mutationFn: (series: boolean) => apiPost<Appointment[]>(`/appointments/${a.id}/cancel${series ? "?series=true" : ""}`),
    onSuccess: (list) => {
      toast.success(list.length > 1 ? `${list.length} appuntamenti annullati` : "Appuntamento annullato");
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const badge =
    a.status === "cancellato" ? ["Annullato", "bg-error-container text-on-error-container"]
      : a.status === "assente" ? ["Non presentato", "bg-error-container text-on-error-container"]
        : upcoming ? ["Confermato", "bg-success-container text-on-success-container"]
          : ["Completato", "bg-surface-container text-muted-foreground"];
  return (
    <li className={cn("rounded-2xl bg-card p-4", a.status === "cancellato" && "opacity-60")} data-testid={`appointment-item-${a.id}`}>
      <div className="flex items-start gap-4">
        <div className="w-16 shrink-0 rounded-xl py-2 text-center" style={{ background: `${a.color}33` }}>
          <p className="text-lg font-semibold tnum leading-none">{a.start}</p>
          <p className="mt-1 text-[11px] text-muted-foreground tnum">{a.duration_min} min</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{a.service_name}</p>
          <p className="text-sm capitalize text-muted-foreground">{longDate(a.date)}</p>
          <p className="text-sm text-muted-foreground">con {a.barber_name} · <span className="tnum">{euro(a.price)}</span>
            {a.reward && <span className="ml-1 inline-flex items-center gap-1 text-primary"><Gift className="size-3" />premio</span>}</p>
          {a.repeat_every_days && <p className="flex items-center gap-1 text-xs text-primary"><Repeat className="size-3" />Ogni {a.repeat_every_days} giorni</p>}
        </div>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", badge[1])}>{badge[0]}</span>
      </div>
      {upcoming && a.status === "confermato" && <AddToCalendar a={a} location={location} />}
      {upcoming && a.status === "confermato" && (tooLate ? (
        <p className="mt-3 text-center text-xs text-muted-foreground" data-testid={`appointment-too-late-${a.id}`}>Mancano meno di 2 ore: per disdire chiama la barberia.</p>
      ) : (
        <div className={cn("mt-3 grid gap-2", a.series_id ? "grid-cols-3" : "grid-cols-2")}>
          <Button variant="outline" size="sm" onClick={() => setMoving(true)} data-testid={`appointment-reschedule-button-${a.id}`}>
            <CalendarClock /> Sposta
          </Button>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={cancel.isPending}
            data-testid={`appointment-cancel-button-${a.id}`}
            onClick={() => { if (window.confirm("Vuoi annullare questo appuntamento?")) cancel.mutate(false); }}>
            {cancel.isPending ? <Loader2 className="animate-spin" /> : <CalendarX2 />} Annulla
          </Button>
          {a.series_id && (
            <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={cancel.isPending}
              data-testid={`appointment-cancel-series-button-${a.id}`}
              onClick={() => { if (window.confirm("Annullare questo e tutti i successivi della serie?")) cancel.mutate(true); }}>
              <Repeat /> Annulla serie
            </Button>
          )}
        </div>
      ))}
      {moving && <RescheduleDialog a={a} open={moving} onOpenChange={setMoving} />}
    </li>
  );
}

export default function MyBookings() {
  const shop = useShop();
  const q = useQuery({ queryKey: ["appointments", "mine"], queryFn: () => apiGet<Appointment[]>("/appointments/mine") });
  const today = shop.data?.today ?? "";
  const soon = new Date(Date.now() + 2 * 3600 * 1000);
  const nowKey = `${soon.getDate() === new Date().getDate() ? today : ""} ${String(soon.getHours()).padStart(2, "0")}:${String(soon.getMinutes()).padStart(2, "0")}`;
  const all = q.data ?? [];
  const upcoming = all.filter((a) => a.date >= today && a.status === "confermato").sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  const past = all.filter((a) => !upcoming.includes(a));

  return (
    <ClientLayout title="Prenotazioni">
      <Link to="/avvisami" data-testid="bookings-waitlist-link"
        className="mb-5 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary-container px-4 py-3 text-sm transition-colors hover:border-primary">
        <BellRing className="size-5 text-primary" />
        <span className="flex-1 font-medium text-on-primary-container">Avvisami se si libera un posto</span>
      </Link>
      {q.isPending && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>}
      {q.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Prenotazioni non disponibili al momento.</p>}
      {q.data && (
        <>
          <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">In programma</h2>
          {upcoming.length === 0 ? (
            <div className="mb-8 rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="my-bookings-empty">
              Nessun appuntamento in programma. Tocca il + per prenotare.
            </div>
          ) : (
            <ul className="mb-8 space-y-3" data-testid="upcoming-list">{upcoming.map((a) => <Row key={a.id} a={a} upcoming nowKey={nowKey} location={shop.data?.contacts.address ?? ""} />)}</ul>
          )}
          {past.length > 0 && (
            <>
              <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Storico</h2>
              <ul className="space-y-3" data-testid="past-list">{past.map((a) => <Row key={a.id} a={a} upcoming={false} nowKey={nowKey} />)}</ul>
            </>
          )}
        </>
      )}
    </ClientLayout>
  );
}
