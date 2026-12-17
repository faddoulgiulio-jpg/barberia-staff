import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarX2, Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg, euro, longDate, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/lib/types";

function Row({ a, upcoming }: { a: Appointment; upcoming: boolean }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => apiPost<Appointment>(`/appointments/${a.id}/cancel`),
    onSuccess: () => {
      toast.success("Appuntamento annullato");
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
        </div>
        <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", badge[1])}>{badge[0]}</span>
      </div>
      {upcoming && a.status === "confermato" && (
        <Button variant="outline" size="sm" className="mt-3 w-full text-destructive hover:text-destructive" disabled={cancel.isPending}
          data-testid={`appointment-cancel-button-${a.id}`}
          onClick={() => { if (window.confirm("Vuoi annullare questo appuntamento?")) cancel.mutate(); }}>
          {cancel.isPending ? <Loader2 className="animate-spin" /> : <CalendarX2 />} Annulla appuntamento
        </Button>
      )}
    </li>
  );
}

export default function MyBookings() {
  const shop = useShop();
  const q = useQuery({ queryKey: ["appointments", "mine"], queryFn: () => apiGet<Appointment[]>("/appointments/mine") });
  const today = shop.data?.today ?? "";
  const all = q.data ?? [];
  const upcoming = all.filter((a) => a.date >= today && a.status === "confermato").sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  const past = all.filter((a) => !upcoming.includes(a));

  return (
    <ClientLayout title="Prenotazioni">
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
            <ul className="mb-8 space-y-3" data-testid="upcoming-list">{upcoming.map((a) => <Row key={a.id} a={a} upcoming />)}</ul>
          )}
          {past.length > 0 && (
            <>
              <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Storico</h2>
              <ul className="space-y-3" data-testid="past-list">{past.map((a) => <Row key={a.id} a={a} upcoming={false} />)}</ul>
            </>
          )}
        </>
      )}
    </ClientLayout>
  );
}
