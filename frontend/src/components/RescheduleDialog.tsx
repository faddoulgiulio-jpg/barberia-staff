import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import DayStrip from "@/components/DayStrip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg, longDate, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment, Availability, RescheduleIn } from "@/lib/types";

/** Client moves an appointment to another day/time/barber (allowed up to 2 hours before). */
export default function RescheduleDialog({ a, open, onOpenChange, staff = false }: { a: Appointment; open: boolean; onOpenChange: (o: boolean) => void; staff?: boolean }) {
  const shop = useShop();
  const qc = useQueryClient();
  const today = shop.data?.today ?? "";
  const [barber, setBarber] = useState(a.barber_id);
  const [date, setDate] = useState(a.date);
  const [slot, setSlot] = useState<string | null>(null);
  const closed = shop.data?.hours.days.filter((d) => d.ranges.length === 0).map((d) => d.weekday) ?? [];
  const avail = useQuery({
    queryKey: ["availability", a.service_id, barber, date, a.id],
    queryFn: () => apiGet<Availability>(`/availability?service_id=${a.service_id}&barber_id=${barber}&date=${date}&exclude=${a.id}`),
    enabled: open,
  });
  const move = useMutation({
    mutationFn: (body: RescheduleIn) => apiPost<Appointment>(`/appointments/${a.id}/reschedule`, body),
    onSuccess: (n) => {
      toast.success(`Spostato a ${longDate(n.date)} alle ${n.start}`);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["closures"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      onOpenChange(false);
    },
    onError: (e) => { toast.error(errMsg(e, "Spostamento non riuscito")); void avail.refetch(); },
  });
  const slots = (avail.data?.slots ?? []).filter((s) => !(barber === a.barber_id && date === a.date && s === a.start));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" data-testid="reschedule-dialog">
        <DialogHeader>
          <DialogTitle>Sposta {a.service_name}</DialogTitle>
          <DialogDescription>{staff ? `${a.client_name} · ` : ""}Ora: {longDate(a.date)} alle {a.start} con {a.barber_name}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {shop.data?.barbers.map((b) => (
            <button key={b.id} type="button" onClick={() => { setBarber(b.id); setSlot(null); }} data-testid={`reschedule-barber-${b.id}`} aria-pressed={barber === b.id}
              className={cn("rounded-xl border-2 p-2.5 text-sm font-medium transition-[border-color,background-color] duration-150",
                barber === b.id ? "border-primary bg-primary-container" : "border-transparent bg-surface-container")}>{b.name}</button>
          ))}
        </div>
        {today && <DayStrip date={date} today={today} minDate={today} closedWeekdays={closed} onChange={(d) => { setDate(d); setSlot(null); }} />}
        <div className="grid min-h-24 grid-cols-4 gap-2" data-testid="reschedule-slots">
          {avail.isPending && Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-muted" />)}
          {avail.data && slots.length === 0 && <p className="col-span-4 py-4 text-center text-sm text-muted-foreground">{avail.data.closed ? "Chiuso in questo giorno." : "Nessun orario libero."}</p>}
          {slots.map((s) => (
            <button key={s} type="button" onClick={() => setSlot(s)} data-testid={`reschedule-slot-${s.replace(":", "")}`} aria-pressed={slot === s}
              className={cn("h-11 rounded-xl text-sm font-medium tnum transition-[background-color,color] duration-150",
                slot === s ? "bg-primary text-primary-foreground" : "bg-surface-container hover:bg-primary/30")}>{s}</button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="reschedule-cancel-button">Indietro</Button>
          <Button disabled={!slot || move.isPending} data-testid="reschedule-confirm-button"
            onClick={() => slot && move.mutate({ barber_id: barber, date, start: slot })}>
            {move.isPending && <Loader2 className="animate-spin" />} {slot ? `Sposta alle ${slot}` : "Scegli un orario"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
