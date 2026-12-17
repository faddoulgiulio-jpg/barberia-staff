import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import DayNav from "@/components/DayNav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg, euro, fmtMin, longDate, toMin, useShop, weekdayOf } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment, StaffBookingIn } from "@/lib/types";

const PX = 1.6; // pixel per minuto → 15 min = 24px
const STEP = 15;

interface Draft { barber_id: string; start: string }

function NewAppointmentDialog({ date, draft, onClose }: { date: string; draft: Draft | null; onClose: () => void }) {
  const qc = useQueryClient();
  const shop = useShop();
  const [form, setForm] = useState({ client_name: "", client_phone: "", service_id: "", barber_id: "", start: "", notes: "" });
  const [lastDraft, setLastDraft] = useState<Draft | null>(null);
  if (draft !== lastDraft) {
    setLastDraft(draft);
    if (draft) setForm({ client_name: "", client_phone: "", service_id: shop.data?.services[0]?.id ?? "", barber_id: draft.barber_id, start: draft.start, notes: "" });
  }
  const create = useMutation({
    mutationFn: (body: StaffBookingIn) => apiPost<Appointment>("/staff/appointments", body),
    onSuccess: (a) => {
      toast.success(`Appuntamento aggiunto alle ${a.start}`);
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e, "Impossibile salvare")),
  });
  const services = shop.data?.services ?? [];
  const barbers = shop.data?.barbers ?? [];
  const valid = form.client_name.trim() && form.service_id && form.barber_id && /^\d{2}:\d{2}$/.test(form.start);
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="staff-new-appointment-dialog">
        <DialogHeader>
          <DialogTitle>Nuovo appuntamento</DialogTitle>
          <DialogDescription className="capitalize">{longDate(date)}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (valid) create.mutate({ ...form, date });
        }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="na-name">Cliente</Label>
              <Input id="na-name" className="h-11" value={form.client_name} placeholder="Nome e cognome" data-testid="staff-new-client-name-input"
                onChange={(e) => setForm({ ...form, client_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="na-phone">Telefono</Label>
              <Input id="na-phone" className="h-11" type="tel" value={form.client_phone} placeholder="Facoltativo" data-testid="staff-new-client-phone-input"
                onChange={(e) => setForm({ ...form, client_phone: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Servizio</Label>
            <Select value={form.service_id} onValueChange={(v: string) => setForm({ ...form, service_id: v })}>
              <SelectTrigger className="h-11 w-full" data-testid="staff-new-service-select">
                <SelectValue>{(v) => { const s = services.find((x) => x.id === v); return s ? `${s.name} · ${s.duration_min} min` : "Scegli"; }}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {services.map((s) => <SelectItem key={s.id} value={s.id} data-testid={`staff-new-service-option-${s.id}`}>{s.name} · {s.duration_min} min · {euro(s.price)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Barbiere</Label>
              <Select value={form.barber_id} onValueChange={(v: string) => setForm({ ...form, barber_id: v })}>
                <SelectTrigger className="h-11 w-full" data-testid="staff-new-barber-select">
                  <SelectValue>{(v) => barbers.find((b) => b.id === v)?.name ?? "Scegli"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {barbers.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="na-start">Orario</Label>
              <Input id="na-start" type="time" step={900} className="h-11 tnum" value={form.start} data-testid="staff-new-start-input"
                onChange={(e) => setForm({ ...form, start: e.target.value })} />
            </div>
          </div>
          <Textarea placeholder="Note (facoltativo)" value={form.notes} maxLength={200} data-testid="staff-new-notes-input"
            onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annulla</Button>
            <Button type="submit" disabled={!valid || create.isPending} data-testid="staff-new-submit-button">
              {create.isPending && <Loader2 className="animate-spin" />} Salva appuntamento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: string) => apiPost<Appointment>(`/appointments/${id}/cancel`),
    onSuccess: () => {
      toast.success("Appuntamento cancellato");
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="staff-appointment-detail-dialog">
        {appt && (
          <>
            <DialogHeader>
              <DialogTitle data-testid="detail-client-name">{appt.client_name}</DialogTitle>
              <DialogDescription className="capitalize tnum">{longDate(appt.date)} · {appt.start}–{appt.end}</DialogDescription>
            </DialogHeader>
            <dl className="divide-y rounded-lg border text-sm">
              {[["Servizio", `${appt.service_name} · ${appt.duration_min} min`], ["Barbiere", appt.barber_name], ["Prezzo", euro(appt.price)],
                ...(appt.client_email ? [["Email", appt.client_email]] : []), ...(appt.notes ? [["Note", appt.notes]] : []),
                ["Origine", appt.client_user_id ? "Prenotato dall'app" : "Inserito dallo staff"]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium tnum break-all">{v}</dd>
                </div>
              ))}
            </dl>
            <DialogFooter className="gap-2">
              <Button variant="outline" className="text-destructive hover:text-destructive" disabled={cancel.isPending} data-testid="detail-cancel-appointment-button"
                onClick={() => { if (window.confirm("Cancellare questo appuntamento?")) cancel.mutate(appt.id); }}>
                {cancel.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Cancella
              </Button>
              {appt.client_phone && (
                <a href={`tel:${appt.client_phone.replace(/\s/g, "")}`} data-testid="detail-call-link"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
                  <Phone className="size-4" /> Chiama {appt.client_phone}
                </a>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function StaffAgenda() {
  const shop = useShop();
  const today = shop.data?.today ?? "";
  const [picked, setPicked] = useState("");
  const date = picked || today;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<Appointment | null>(null);

  const agenda = useQuery({
    queryKey: ["agenda", date],
    queryFn: () => apiGet<Appointment[]>(`/staff/agenda?date=${date}`),
    enabled: !!date,
    refetchInterval: 30000,
  });

  const ranges = useMemo(() => {
    if (!shop.data || !date) return [];
    return shop.data.hours.days.find((d) => d.weekday === weekdayOf(date))?.ranges ?? [];
  }, [shop.data, date]);

  const appts = agenda.data ?? [];
  const opens = ranges.map((r) => toMin(r.start));
  const closes = ranges.map((r) => toMin(r.end));
  const dayStart = Math.floor(Math.min(opens.length ? Math.min(...opens) : 540, ...appts.map((a) => toMin(a.start))) / 60) * 60;
  const dayEnd = Math.ceil(Math.max(closes.length ? Math.max(...closes) : 1170, ...appts.map((a) => toMin(a.end))) / 60) * 60;
  const cells = Array.from({ length: (dayEnd - dayStart) / STEP }, (_, i) => dayStart + i * STEP);
  const isOpen = (m: number) => ranges.some((r) => m >= toMin(r.start) && m < toMin(r.end));
  const barbers = shop.data?.barbers ?? [];
  const total = appts.reduce((s, a) => s + a.price, 0);

  return (
    <StaffLayout>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-semibold sm:text-2xl">Agenda</h1>
          <p className="text-sm text-muted-foreground tnum" data-testid="agenda-summary">
            {appts.length} appuntamenti · {euro(total)} previsti{ranges.length === 0 && date ? " · Giorno di chiusura" : ""}
          </p>
        </div>
        <Button onClick={() => setDraft({ barber_id: barbers[0]?.id ?? "", start: ranges[0]?.start ?? "09:00" })} data-testid="agenda-new-appointment-button" disabled={!shop.data}>
          <Plus /> Nuovo appuntamento
        </Button>
      </div>
      <div className="mb-4 flex items-center gap-2">
        <div className="min-w-0 flex-1">{date && <DayNav date={date} today={today} onChange={setPicked} />}</div>
        {date !== today && <Button variant="outline" className="h-11" onClick={() => setPicked(today)} data-testid="agenda-today-button">Oggi</Button>}
      </div>

      <div className="overflow-clip rounded-xl border bg-card" data-testid="agenda-grid">
        <div className="sticky top-14 z-10 grid grid-cols-[44px_1fr_1fr] border-b bg-card sm:grid-cols-[56px_1fr_1fr]">
          <div />
          {barbers.map((b, i) => {
            const n = appts.filter((a) => a.barber_id === b.id).length;
            return (
              <div key={b.id} className={cn("flex items-center gap-2 px-2 py-3 sm:px-4", i === 0 && "border-r")} data-testid={`agenda-column-header-${b.id}`}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-sm font-bold text-background">{b.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{b.name}</p>
                  <p className="text-[11px] text-muted-foreground tnum">Poltrona {i + 1} · {n} app.</p>
                </div>
              </div>
            );
          })}
        </div>

        {(shop.isPending || agenda.isPending) && <div className="h-96 animate-pulse bg-muted/50" />}
        {agenda.isError && <p className="p-6 text-sm text-muted-foreground">Agenda non disponibile al momento.</p>}
        {shop.data && agenda.data && (
          <div className="grid grid-cols-[44px_1fr_1fr] sm:grid-cols-[56px_1fr_1fr]">
            <div className="relative" style={{ height: (dayEnd - dayStart) * PX }}>
              {cells.filter((m) => m % 60 === 0 || m % 30 === 0).map((m) => (
                <span key={m} className={cn("absolute right-1.5 -translate-y-1/2 text-[11px] tnum sm:right-2", m % 60 === 0 ? "font-semibold text-foreground" : "text-muted-foreground")}
                  style={{ top: (m - dayStart) * PX }}>
                  {m === dayStart ? "" : fmtMin(m)}
                </span>
              ))}
            </div>
            {barbers.map((b, i) => (
              <div key={b.id} className={cn("relative", i === 0 && "border-r")} style={{ height: (dayEnd - dayStart) * PX }} data-testid={`agenda-column-${b.id}`}>
                {cells.map((m) => (
                  <button key={m} type="button" aria-label={`Aggiungi ${b.name} ${fmtMin(m)}`} data-testid={`agenda-cell-${b.id}-${fmtMin(m).replace(":", "")}`}
                    onClick={() => setDraft({ barber_id: b.id, start: fmtMin(m) })}
                    className={cn("absolute inset-x-0 border-t transition-colors hover:bg-primary-container/60",
                      m % 60 === 0 ? "border-border" : "border-border/40 border-dashed",
                      !isOpen(m) && "bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--surface-container)_6px_8px)]")}
                    style={{ top: (m - dayStart) * PX, height: STEP * PX }} />
                ))}
                {appts.filter((a) => a.barber_id === b.id).map((a) => {
                  const top = (toMin(a.start) - dayStart) * PX;
                  const h = Math.max((toMin(a.end) - toMin(a.start)) * PX - 2, 22);
                  return (
                    <button key={a.id} type="button" onClick={() => setDetail(a)} data-testid={`agenda-appointment-${a.id}`}
                      className={cn("absolute inset-x-1 z-[1] overflow-hidden rounded-md border-l-4 px-2 py-1 text-left shadow-sm transition-[filter] hover:brightness-95 sm:inset-x-1.5",
                        a.client_user_id ? "border-primary bg-primary-container text-on-primary-container" : "border-foreground bg-surface-container text-foreground")}
                      style={{ top: top + 1, height: h }}>
                      <p className="truncate text-xs font-semibold leading-tight">{a.client_name}</p>
                      {h > 34 && <p className="truncate text-[11px] leading-tight tnum opacity-80">{a.start}–{a.end} · {a.service_name}</p>}
                      {h > 52 && a.client_phone && <p className="truncate text-[11px] leading-tight tnum opacity-80">{a.client_phone}</p>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-primary bg-primary-container" /> Prenotato dall'app</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-foreground bg-surface-container" /> Inserito dallo staff</span>
        <span>Tocca uno spazio libero per aggiungere un appuntamento</span>
      </div>

      <NewAppointmentDialog date={date} draft={draft} onClose={() => setDraft(null)} />
      <DetailDialog appt={detail} onClose={() => setDetail(null)} />
    </StaffLayout>
  );
}
