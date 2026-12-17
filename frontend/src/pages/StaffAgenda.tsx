import { useSearchParams } from "react-router-dom";
import { ClosureDialog, ClosureRow, useClosures } from "@/components/Closures";
import RescheduleDialog from "@/components/RescheduleDialog";
import WhatsAppButton from "@/components/WhatsAppButton";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CalendarClock, CalendarOff, GripVertical, Gift, Loader2, Phone, Plus, RefreshCw, Repeat, Ticket, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import DayStrip from "@/components/DayStrip";
import ClientPicker from "@/components/ClientPicker";
import RepeatPicker from "@/components/RepeatPicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { durLabel, errMsg, euro, fmtMin, longDate, shortDate, toMin, useShop, weekdayOf } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment, BookingResult, ClientRow, RepeatDays, RescheduleIn, StaffBookingIn, StampConfirmIn, StatusIn } from "@/lib/types";

const PX = 1.9; // pixel per minuto → 15 min ≈ 28px
const STEP = 15;

interface Draft { barber_id: string; start: string }

function NewAppointmentDialog({ date, draft, onClose }: { date: string; draft: Draft | null; onClose: () => void }) {
  const qc = useQueryClient();
  const shop = useShop();
  const blank = { client_name: "", client_phone: "", service_id: "", barber_id: "", start: "", notes: "" };
  const [form, setForm] = useState(blank);
  const [kind, setKind] = useState<"registrato" | "nuovo">("registrato");
  const [client, setClient] = useState<ClientRow | null>(null);
  const [repeat, setRepeat] = useState<{ every: RepeatDays | null; count: number }>({ every: null, count: 1 });
  const [lastDraft, setLastDraft] = useState<Draft | null>(null);
  if (draft !== lastDraft) {
    setLastDraft(draft);
    if (draft) {
      setForm({ ...blank, service_id: shop.data?.services[0]?.id ?? "", barber_id: draft.barber_id, start: draft.start });
      setClient(null);
      setRepeat({ every: null, count: 1 });
    }
  }
  const create = useMutation({
    mutationFn: (body: StaffBookingIn) => apiPost<BookingResult>("/staff/appointments", body),
    onSuccess: (r) => {
      const a = r.appointments[0];
      toast.success(r.appointments.length > 1 ? `${r.appointments.length} appuntamenti creati (ogni ${a.repeat_every_days} giorni)` : `Appuntamento aggiunto alle ${a.start}${a.reward ? " (premio fedeltà)" : ""}`);
      if (r.skipped.length) toast.warning(`Date saltate perché occupate: ${r.skipped.map(shortDate).join(", ")}`, { duration: 8000 });
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      void qc.invalidateQueries({ queryKey: ["staff-clients"] });
      onClose();
    },
    onError: (e) => toast.error(errMsg(e, "Impossibile salvare")),
  });
  const services = shop.data?.services ?? [];
  const barbers = shop.data?.barbers ?? [];
  const who = kind === "registrato" ? !!client : !!form.client_name.trim();
  const valid = who && form.service_id && form.barber_id && /^\d{2}:\d{2}$/.test(form.start);
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="staff-new-appointment-dialog">
        <DialogHeader>
          <DialogTitle>Nuovo appuntamento</DialogTitle>
          <DialogDescription className="capitalize">{longDate(date)}</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          create.mutate({ ...form, date, repeat_every_days: repeat.every, repeat_count: repeat.every ? repeat.count : 1, client_user_id: kind === "registrato" ? client?.user_id ?? null : null,
            client_name: kind === "nuovo" ? form.client_name : "", client_phone: kind === "nuovo" ? form.client_phone : "" });
        }}>
          <Tabs value={kind} onValueChange={(v) => setKind(v as "registrato" | "nuovo")}>
            <TabsList className="w-full">
              <TabsTrigger value="registrato" data-testid="staff-new-kind-registered">Cliente dell'app</TabsTrigger>
              <TabsTrigger value="nuovo" data-testid="staff-new-kind-walkin">Altro cliente</TabsTrigger>
            </TabsList>
          </Tabs>
          {kind === "registrato" ? (
            <ClientPicker value={client} onChange={setClient} testid="staff-new-client-picker" />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Input className="h-11" value={form.client_name} placeholder="Nome e cognome" data-testid="staff-new-client-name-input"
                onChange={(e) => setForm({ ...form, client_name: e.target.value })} />
              <Input className="h-11" type="tel" value={form.client_phone} placeholder="Telefono" data-testid="staff-new-client-phone-input"
                onChange={(e) => setForm({ ...form, client_phone: e.target.value })} />
            </div>
          )}
          {client && client.stamps >= (shop.data?.stamps_required ?? 10) && (
            <p className="flex items-center gap-2 text-sm text-primary"><Gift className="size-4" /> Tessera completa: il taglio sarà a {euro(shop.data?.reward_price ?? 10)}</p>
          )}
          <div className="space-y-1.5">
            <Label>Servizio</Label>
            <Select value={form.service_id} onValueChange={(v: string) => setForm({ ...form, service_id: v })}>
              <SelectTrigger className="h-11 w-full" data-testid="staff-new-service-select">
                <SelectValue>{(v) => { const s = services.find((x) => x.id === v); return s ? `${s.name} · ${durLabel(s.duration_min)}` : "Scegli"; }}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} · {durLabel(s.duration_min)} · {euro(s.price)}</SelectItem>)}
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
                <SelectContent>{barbers.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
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
          <RepeatPicker every={repeat.every} count={repeat.count} onChange={(every, count) => setRepeat({ every, count })} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annulla</Button>
            <Button type="submit" disabled={!valid || create.isPending} data-testid="staff-new-submit-button">
              {create.isPending && <Loader2 className="animate-spin" />} Salva
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [moving, setMoving] = useState<Appointment | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["agenda"] });
    void qc.invalidateQueries({ queryKey: ["availability"] });
    void qc.invalidateQueries({ queryKey: ["staff-clients"] });
    onClose();
  };
  const cancel = useMutation({
    mutationFn: ({ id, series }: { id: string; series: boolean }) => apiPost<Appointment[]>(`/appointments/${id}/cancel${series ? "?series=true" : ""}`),
    onSuccess: (list) => { toast.success(list.length > 1 ? `${list.length} appuntamenti cancellati` : "Appuntamento cancellato"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const status = useMutation({
    mutationFn: ({ id, body }: { id: string; body: StatusIn }) => apiPatch<Appointment>(`/staff/appointments/${id}/status`, body),
    onSuccess: (a) => { toast.success(a.status === "assente" ? "Segnato come non presentato" : "Segnato come presente"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const stamp = useMutation({
    mutationFn: ({ id, body }: { id: string; body: StampConfirmIn }) => apiPatch<Appointment>(`/staff/appointments/${id}/stamp`, body),
    onSuccess: (a) => { toast.success(a.stamp_confirmed ? "Bollino confermato sulla tessera" : "Bollino tolto"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const canStamp = !!appt?.client_user_id && !appt.reward && appt.status === "confermato";
  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="staff-appointment-detail-dialog">
        {appt && (
          <>
            <DialogHeader>
              <DialogTitle data-testid="detail-client-name">{appt.client_name}</DialogTitle>
              <DialogDescription className="capitalize tnum">{longDate(appt.date)} · {appt.start}–{appt.end}</DialogDescription>
            </DialogHeader>
            <dl className="divide-y rounded-xl border text-sm">
              {[["Servizio", `${appt.service_name} · ${durLabel(appt.duration_min)}`], ["Barbiere", appt.barber_name],
                ["Prezzo", `${euro(appt.price)}${appt.reward ? " · premio fedeltà" : ""}`],
                ...(appt.client_phone ? [["Telefono", appt.client_phone]] : []),
                ...(appt.client_email ? [["Email", appt.client_email]] : []), ...(appt.notes ? [["Note", appt.notes]] : []),
                ["Origine", appt.client_user_id ? "Prenotato dall'app" : "Inserito dallo staff"],
                ...(appt.status === "assente" ? [["Stato", "Non presentato"]] : [])].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium tnum break-all">{v}</dd>
                </div>
              ))}
            </dl>
            {canStamp && (
              <Button size="lg" className="h-12 w-full" variant={appt.stamp_confirmed ? "outline" : "default"} disabled={stamp.isPending}
                data-testid="detail-confirm-stamp-button"
                onClick={() => stamp.mutate({ id: appt.id, body: { confirmed: !appt.stamp_confirmed } })}>
                {stamp.isPending ? <Loader2 className="animate-spin" /> : appt.stamp_confirmed ? <BadgeCheck /> : <Ticket />}
                {appt.stamp_confirmed ? "Bollino confermato · tocca per togliere" : "Conferma bollino tessera"}
              </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" disabled={status.isPending} data-testid="detail-noshow-button"
                onClick={() => status.mutate({ id: appt.id, body: { status: appt.status === "assente" ? "confermato" : "assente" } })}>
                <UserX /> {appt.status === "assente" ? "Era presente" : "Non presentato"}
              </Button>
              <Button variant="outline" className="text-destructive hover:text-destructive" disabled={cancel.isPending} data-testid="detail-cancel-appointment-button"
                onClick={() => { if (window.confirm("Cancellare questo appuntamento?")) cancel.mutate({ id: appt.id, series: false }); }}>
                {cancel.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Cancella
              </Button>
              {appt.series_id && (
                <Button variant="outline" className="col-span-2 text-destructive hover:text-destructive" disabled={cancel.isPending} data-testid="detail-cancel-series-button"
                  onClick={() => { if (window.confirm("Cancellare questo e tutti i successivi della serie?")) cancel.mutate({ id: appt.id, series: true }); }}>
                  <Repeat /> Cancella tutta la serie (ogni {appt.repeat_every_days} giorni)
                </Button>
              )}
              {appt.status === "confermato" && (
                <Button variant="outline" className="col-span-2" onClick={() => setMoving(appt)} data-testid="detail-reschedule-button">
                  <CalendarClock /> Sposta appuntamento
                </Button>
              )}
              {appt.client_phone && (
                <a href={`tel:${appt.client_phone.replace(/\s/g, "")}`} data-testid="detail-call-link"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90">
                  <Phone className="size-4" /> Chiama
                </a>
              )}
              <WhatsAppButton phone={appt.client_phone} testid="detail-whatsapp-link" className={cn(!appt.client_phone && "col-span-2")}
                text={`Ciao ${appt.client_name.split(" ")[0]}, ti scrivo da L'officina del barbiere per il tuo appuntamento di ${longDate(appt.date)} alle ${appt.start}. `} />
            </div>
          </>
        )}
      </DialogContent>
      {moving && <RescheduleDialog a={moving} open={!!moving} staff
        onOpenChange={(o) => { if (!o) { setMoving(null); void qc.invalidateQueries({ queryKey: ["agenda"] }); onClose(); } }} />}
    </Dialog>
  );
}

export default function StaffAgenda() {
  const shop = useShop();
  const today = shop.data?.today ?? "";
  const [params] = useSearchParams();
  const fromLink = params.get("data") ?? "";
  const [picked, setPicked] = useState(/^\d{4}-\d{2}-\d{2}$/.test(fromLink) ? fromLink : "");
  const date = picked || today;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [blocking, setBlocking] = useState(false);
  // Long-press drag: hold ~0.45 s still (so normal scrolling never moves anything), then drag up/down in 15-min steps.
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null);
  const [pendingMove, setPendingMove] = useState<{ appt: Appointment; start: string } | null>(null);
  const press = useRef<{ id: string; y0: number; timer: number; active: boolean; offset: number } | null>(null);
  const suppressClick = useRef(false);
  const qc = useQueryClient();
  const move = useMutation({
    mutationFn: ({ appt, start }: { appt: Appointment; start: string }) =>
      apiPost<Appointment>(`/appointments/${appt.id}/reschedule`, { barber_id: appt.barber_id, date: appt.date, start } satisfies RescheduleIn),
    onSuccess: (a) => { toast.success(`Spostato alle ${a.start}`); void qc.invalidateQueries({ queryKey: ["agenda"] }); void qc.invalidateQueries({ queryKey: ["availability"] }); },
    onError: (e) => toast.error(errMsg(e, "Spostamento non riuscito")),
    onSettled: () => { setPendingMove(null); setDrag(null); },
  });
  const closures = useClosures();
  const dayBlocks = (closures.data ?? []).filter((c) => c.date_from <= date && c.date_to >= date);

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
  const live = appts.filter((a) => a.status === "confermato");
  const total = live.reduce((s, a) => s + a.price, 0);
  const closedWeekdays = shop.data?.hours.days.filter((d) => d.ranges.length === 0).map((d) => d.weekday) ?? [];

  const blockScroll = (e: TouchEvent) => e.preventDefault();
  const clampOffset = (a: Appointment, dy: number) => {
    const raw = Math.round(dy / PX / STEP) * STEP;
    const s = toMin(a.start);
    return Math.max(dayStart - s, Math.min(dayEnd - toMin(a.end), raw));
  };
  const startPress = (a: Appointment, y: number) => {
    if (a.status !== "confermato" || move.isPending) return;
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.active = true;
      navigator.vibrate?.(15);
      document.addEventListener("touchmove", blockScroll, { passive: false });
      setDrag({ id: a.id, offset: 0 });
    }, 450);
    press.current = { id: a.id, y0: y, timer, active: false, offset: 0 };
  };
  const movePress = (a: Appointment, y: number) => {
    const p = press.current;
    if (!p || p.id !== a.id) return;
    if (!p.active) { if (Math.abs(y - p.y0) > 8) { window.clearTimeout(p.timer); press.current = null; } return; }
    const off = clampOffset(a, y - p.y0);
    if (off !== p.offset) { p.offset = off; setDrag({ id: a.id, offset: off }); navigator.vibrate?.(5); }
  };
  const endPress = (a: Appointment) => {
    const p = press.current;
    press.current = null;
    document.removeEventListener("touchmove", blockScroll);
    if (!p) return;
    window.clearTimeout(p.timer);
    if (!p.active) return;
    suppressClick.current = true;
    if (p.offset === 0) { setDrag(null); return; }
    setPendingMove({ appt: a, start: fmtMin(toMin(a.start) + p.offset) });
  };
  const mouseDrag = (a: Appointment, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    startPress(a, e.clientY);
    const mm = (ev: MouseEvent) => movePress(a, ev.clientY);
    const mu = () => { window.removeEventListener("mousemove", mm); window.removeEventListener("mouseup", mu); endPress(a); };
    window.addEventListener("mousemove", mm);
    window.addEventListener("mouseup", mu);
  };

  return (
    <StaffLayout title="Agenda">
      <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
        {date && <DayStrip date={date} today={today} onChange={setPicked} closedWeekdays={closedWeekdays} />}
        <div className="flex items-center gap-2">
          <p className="mr-auto text-sm text-muted-foreground tnum lg:mr-3 lg:text-right" data-testid="agenda-summary">
            {live.length} appuntamenti<br className="hidden lg:block" /> <span className="text-foreground">{euro(total)}</span> previsti
            {ranges.length === 0 && date ? " · Chiuso" : ""}
          </p>
          <Button variant="outline" size="icon-lg" aria-label="Aggiorna" onClick={() => void agenda.refetch()} data-testid="agenda-refresh-button">
            <RefreshCw className={cn(agenda.isFetching && "animate-spin")} />
          </Button>
          <Button variant="outline" size="lg" className="h-11" onClick={() => setBlocking(true)} data-testid="agenda-block-button" disabled={!shop.data}>
            <CalendarOff /> Blocca
          </Button>
          <Button size="lg" className="h-11" onClick={() => setDraft({ barber_id: barbers[0]?.id ?? "", start: ranges[0]?.start ?? "09:00" })}
            data-testid="agenda-new-appointment-button" disabled={!shop.data}>
            <Plus /> Nuovo
          </Button>
        </div>
      </div>

      {dayBlocks.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2" data-testid="agenda-day-closures">
          {dayBlocks.map((c) => <ClosureRow key={c.id} c={{ ...c, conflicts: c.conflicts.filter((a) => a.date === date) }} compact />)}
        </ul>
      )}
      <div className="mt-4 overflow-clip rounded-2xl border bg-background" data-testid="agenda-grid">
        <div className="sticky top-16 z-10 grid grid-cols-[52px_1fr_1fr] border-b bg-surface-container sm:grid-cols-[64px_1fr_1fr]">
          <div />
          {barbers.map((b) => (
            <div key={b.id} className="border-l border-white/20 px-2 py-4 text-center" data-testid={`agenda-column-header-${b.id}`}>
              <p className="truncate text-lg font-medium">{b.name}</p>
              <p className="text-[11px] text-muted-foreground tnum">{live.filter((a) => a.barber_id === b.id).length} appuntamenti</p>
            </div>
          ))}
        </div>

        {(shop.isPending || agenda.isPending) && <div className="h-96 animate-pulse bg-muted/30" />}
        {agenda.isError && <p className="p-6 text-sm text-muted-foreground">Agenda non disponibile al momento.</p>}
        {shop.data && agenda.data && (
          <div className="grid grid-cols-[52px_1fr_1fr] sm:grid-cols-[64px_1fr_1fr]">
            <div className="relative" style={{ height: (dayEnd - dayStart) * PX }}>
              {cells.map((m) => (
                <span key={m} className={cn("absolute right-2 text-[11px] tnum", m % 30 === 0 ? "text-[13px] font-semibold text-foreground" : "text-muted-foreground")}
                  style={{ top: (m - dayStart) * PX + 2 }}>
                  {fmtMin(m)}
                </span>
              ))}
            </div>
            {barbers.map((b) => (
              <div key={b.id} className="relative border-l border-white/20" style={{ height: (dayEnd - dayStart) * PX }} data-testid={`agenda-column-${b.id}`}>
                {cells.map((m) => (
                  <button key={m} type="button" aria-label={`Aggiungi ${b.name} ${fmtMin(m)}`} data-testid={`agenda-cell-${b.id}-${fmtMin(m).replace(":", "")}`}
                    onClick={() => setDraft({ barber_id: b.id, start: fmtMin(m) })}
                    className={cn("absolute inset-x-0 border-t transition-colors hover:bg-primary/15",
                      m % 60 === 0 ? "border-white/25" : "border-white/[0.06]",
                      !isOpen(m) && "bg-[repeating-linear-gradient(135deg,transparent_0_7px,rgb(255_255_255/0.08)_7px_9px)]")}
                    style={{ top: (m - dayStart) * PX, height: STEP * PX }} />
                ))}
                {dayBlocks.filter((c) => !c.barber_id || c.barber_id === b.id).map((c) => {
                  const s = c.start ? toMin(c.start) : dayStart, e = c.end ? toMin(c.end) : dayEnd;
                  return (
                    <div key={c.id} data-testid={`agenda-closure-${b.id}-${c.id}`}
                      className="pointer-events-none absolute inset-x-0 z-0 flex items-start justify-center border-y border-primary/40 bg-[repeating-linear-gradient(135deg,color-mix(in_oklab,var(--primary)_18%,transparent)_0_8px,transparent_8px_14px)] pt-1"
                      style={{ top: (Math.max(s, dayStart) - dayStart) * PX, height: (Math.min(e, dayEnd) - Math.max(s, dayStart)) * PX }}>
                      <span className="rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-semibold text-primary">{c.reason || (c.start ? "Pausa" : "Chiuso")}</span>
                    </div>
                  );
                })}
                {appts.filter((a) => a.barber_id === b.id).map((a) => {
                  const top = (toMin(a.start) - dayStart) * PX;
                  const h = Math.max((toMin(a.end) - toMin(a.start)) * PX - 3, 24);
                  const absent = a.status === "assente";
                  const dragging = drag?.id === a.id;
                  const off = dragging ? drag.offset : 0;
                  return (
                    <div key={a.id} className="contents">
                    {dragging && (
                      <div className="pointer-events-none absolute inset-x-1 z-[1] rounded-xl border-2 border-dashed border-white/40" style={{ top: top + 1.5, height: h }} />
                    )}
                    <button type="button" data-testid={`agenda-appointment-${a.id}`}
                      onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } setDetail(a); }}
                      onTouchStart={(e) => startPress(a, e.touches[0].clientY)}
                      onTouchMove={(e) => movePress(a, e.touches[0].clientY)}
                      onTouchEnd={() => endPress(a)} onTouchCancel={() => endPress(a)}
                      onMouseDown={(e) => mouseDrag(a, e)}
                      onContextMenu={(e) => e.preventDefault()}
                      className={cn("absolute inset-x-1 z-[1] touch-manipulation select-none overflow-hidden rounded-xl px-2.5 py-1.5 text-left text-white shadow-md [-webkit-touch-callout:none] transition-[filter,transform,box-shadow] hover:brightness-110",
                        absent && "opacity-45 line-through",
                        dragging ? "z-20 scale-[1.03] shadow-2xl ring-2 ring-primary" : "active:scale-[0.99]")}
                      style={{ top: top + 1.5 + off * PX, height: h, background: a.color }}>
                      {dragging && (
                        <span className="absolute top-1 right-1 flex items-center gap-0.5 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold tnum" data-testid="agenda-drag-preview">
                          <GripVertical className="size-3" />{fmtMin(toMin(a.start) + off)}
                        </span>
                      )}
                      <p className="flex items-center gap-1 truncate text-sm font-semibold leading-tight">{a.stamp_confirmed && <BadgeCheck className="size-3.5 shrink-0" />}{a.client_name}</p>
                      {h > 40 && <p className="truncate text-xs leading-tight opacity-90">{a.service_name}</p>}
                      {h > 56 && <p className="truncate text-xs leading-tight tnum opacity-90">{a.start} - {a.end} ({durLabel(a.duration_min)})</p>}
                      {h > 80 && <p className="mt-1 flex items-center gap-1 text-lg font-semibold tnum">{euro(a.price)}{a.reward && <Gift className="size-4" />}{a.series_id && <Repeat className="size-4" />}</p>}
                    </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Tocca uno spazio libero per aggiungere un appuntamento · tocca un appuntamento per i dettagli · tienilo premuto e trascinalo su o giù per spostarlo</p>

      <Dialog open={!!pendingMove} onOpenChange={(o) => { if (!o && !move.isPending) { setPendingMove(null); setDrag(null); } }}>
        <DialogContent data-testid="drag-move-confirm-dialog">
          {pendingMove && (
            <>
              <DialogHeader>
                <DialogTitle>Spostare l'appuntamento?</DialogTitle>
                <DialogDescription className="first-letter:uppercase">
                  {pendingMove.appt.client_name} · {pendingMove.appt.service_name} con {pendingMove.appt.barber_name}
                </DialogDescription>
              </DialogHeader>
              <p className="text-center text-2xl font-semibold tnum" data-testid="drag-move-times">
                {pendingMove.appt.start} <span className="text-muted-foreground">→</span> <span className="text-primary">{pendingMove.start}</span>
              </p>
              <DialogFooter>
                <Button variant="outline" disabled={move.isPending} onClick={() => { setPendingMove(null); setDrag(null); }} data-testid="drag-move-cancel-button">Annulla</Button>
                <Button disabled={move.isPending} onClick={() => move.mutate(pendingMove)} data-testid="drag-move-confirm-button">
                  {move.isPending && <Loader2 className="animate-spin" />} Sposta alle {pendingMove.start}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <NewAppointmentDialog date={date} draft={draft} onClose={() => setDraft(null)} />
      <DetailDialog appt={detail} onClose={() => setDetail(null)} />
      {blocking && <ClosureDialog open={blocking} onOpenChange={setBlocking} initial={{ date_from: date, date_to: date }} />}
    </StaffLayout>
  );
}
