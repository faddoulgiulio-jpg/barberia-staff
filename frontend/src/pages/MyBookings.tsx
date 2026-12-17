import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarX2, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import { Button, buttonVariants } from "@/components/ui/button";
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
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancelled = a.status === "cancellato";
  return (
    <li className={cn("rounded-xl border bg-card p-4", cancelled && "opacity-60")} data-testid={`appointment-item-${a.id}`}>
      <div className="flex items-start gap-4">
        <div className="w-14 shrink-0 rounded-lg bg-surface-container py-2 text-center">
          <p className="text-lg font-bold tnum leading-none">{a.start}</p>
          <p className="mt-1 text-[11px] text-muted-foreground tnum">{a.duration_min} min</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{a.service_name}</p>
          <p className="text-sm capitalize text-muted-foreground">{longDate(a.date)}</p>
          <p className="text-sm text-muted-foreground">con {a.barber_name} · <span className="tnum">{euro(a.price)}</span></p>
        </div>
        {cancelled ? (
          <span className="rounded-full bg-error-container px-2.5 py-0.5 text-xs font-medium text-on-error-container">Annullato</span>
        ) : upcoming ? (
          <span className="rounded-full bg-success-container px-2.5 py-0.5 text-xs font-medium text-on-success-container">Confermato</span>
        ) : (
          <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Completato</span>
        )}
      </div>
      {upcoming && !cancelled && (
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
    <ClientLayout>
      <div className="flex items-center justify-between py-6">
        <h1 className="text-2xl font-semibold">I miei appuntamenti</h1>
        <Link to="/" className={buttonVariants({ size: "sm" })} data-testid="my-bookings-new-button"><Plus /> Prenota</Link>
      </div>
      {q.isPending && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}</div>}
      {q.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Appuntamenti non disponibili al momento.</p>}
      {q.data && (
        <>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">In programma</h2>
          {upcoming.length === 0 ? (
            <div className="mb-8 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="my-bookings-empty">
              Nessun appuntamento in programma.
            </div>
          ) : (
            <ul className="mb-8 space-y-3" data-testid="upcoming-list">{upcoming.map((a) => <Row key={a.id} a={a} upcoming />)}</ul>
          )}
          {past.length > 0 && (
            <>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">Storico</h2>
              <ul className="space-y-3" data-testid="past-list">{past.map((a) => <Row key={a.id} a={a} upcoming={false} />)}</ul>
            </>
          )}
        </>
      )}
    </ClientLayout>
  );
}
