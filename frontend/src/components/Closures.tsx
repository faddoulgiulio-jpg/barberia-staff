import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarOff, Coffee, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { errMsg, fmtMin, shortDate, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Appointment, Closure, ClosureIn } from "@/lib/types";

const ALL = "all";
const TIMES = Array.from({ length: (22 - 7) * 4 + 1 }, (_, i) => fmtMin(7 * 60 + i * 15));

export const useClosures = () => useQuery({ queryKey: ["closures"], queryFn: () => apiGet<Closure[]>("/staff/closures") });

export const closureWhen = (c: ClosureIn) => {
  const days = c.date_from === c.date_to ? shortDate(c.date_from) : `dal ${shortDate(c.date_from)} al ${shortDate(c.date_to)}`;
  return `${days} · ${c.start ? `${c.start}–${c.end}` : "giorno intero"}`;
};

/** Conflicting appointments: staff decide whether to cancel (client gets notified) or keep them. */
export function ConflictList({ items }: { items: Appointment[] }) {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: string) => apiPost<Appointment[]>(`/appointments/${id}/cancel`),
    onSuccess: () => {
      toast.success("Appuntamento annullato, il cliente è stato avvisato");
      void qc.invalidateQueries({ queryKey: ["closures"] });
      void qc.invalidateQueries({ queryKey: ["agenda"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (!items.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-destructive/40 bg-error-container/30 p-3" data-testid="closure-conflicts">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
        <AlertTriangle className="size-4" /> {items.length} {items.length === 1 ? "appuntamento già preso" : "appuntamenti già presi"} in questo periodo
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">Non li ho toccati: decidi tu se annullarli (il cliente riceve l'avviso) o tenerli.</p>
      <ul className="mt-2 divide-y divide-white/10">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-2 py-2 text-sm" data-testid={`closure-conflict-${a.id}`}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{a.client_name}</p>
              <p className="truncate text-xs capitalize text-muted-foreground tnum">{shortDate(a.date)} {a.start} · {a.service_name} · {a.barber_name}</p>
            </div>
            <Link to={`/staff?data=${a.date}`} className="rounded-lg border px-2 py-1 text-xs hover:border-primary" data-testid={`closure-conflict-open-${a.id}`}>Agenda</Link>
            <Button size="sm" variant="outline" className="h-7 text-destructive hover:text-destructive" disabled={cancel.isPending}
              onClick={() => { if (window.confirm(`Annullare l'appuntamento di ${a.client_name}?`)) cancel.mutate(a.id); }}
              data-testid={`closure-conflict-cancel-${a.id}`}>Annulla</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClosureDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Partial<ClosureIn> }) {
  const shop = useShop();
  const qc = useQueryClient();
  const today = shop.data?.today ?? "";
  const [kind, setKind] = useState<"giorni" | "fascia">(initial?.start ? "fascia" : "giorni");
  const [form, setForm] = useState<ClosureIn>({
    barber_id: initial?.barber_id ?? null, date_from: initial?.date_from ?? today, date_to: initial?.date_to ?? initial?.date_from ?? today,
    start: initial?.start ?? "12:00", end: initial?.end ?? "13:00", reason: initial?.reason ?? "",
  });
  const [saved, setSaved] = useState<Closure | null>(null);
  const save = useMutation({
    mutationFn: (body: ClosureIn) => apiPost<Closure>("/staff/closures", body),
    onSuccess: (c) => {
      toast.success("Blocco salvato: i clienti non possono più prenotare in quel periodo");
      void qc.invalidateQueries({ queryKey: ["closures"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
      if (c.conflicts.length) setSaved(c); else onOpenChange(false);
    },
    onError: (e) => toast.error(errMsg(e, "Salvataggio non riuscito")),
  });
  const body: ClosureIn = kind === "giorni"
    ? { ...form, start: null, end: null }
    : { ...form, date_to: form.date_from };
  const valid = body.date_from && body.date_to >= body.date_from && (kind === "giorni" || (body.start ?? "") < (body.end ?? ""));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" data-testid="closure-dialog">
        <DialogHeader>
          <DialogTitle>{saved ? "Blocco salvato" : "Blocca ferie o pausa"}</DialogTitle>
          <DialogDescription>{saved ? closureWhen(saved) : "In questo periodo i clienti non vedono orari liberi e non arrivano avvisi di posti liberi."}</DialogDescription>
        </DialogHeader>
        {saved ? (
          <>
            <ConflictList items={saved.conflicts} />
            <DialogFooter><Button onClick={() => onOpenChange(false)} data-testid="closure-done-button">Fatto</Button></DialogFooter>
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1">
              {([["giorni", "Giorni interi", CalendarOff], ["fascia", "Fascia oraria", Coffee]] as const).map(([k, l, Icon]) => (
                <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} data-testid={`closure-kind-${k}`}
                  className={cn("flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors duration-150",
                    kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground")}><Icon className="size-4" />{l}</button>
              ))}
            </div>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Per chi</p>
              <Select value={form.barber_id ?? ALL} onValueChange={(v) => setForm({ ...form, barber_id: v === ALL ? null : v })}>
                <SelectTrigger className="w-full" data-testid="closure-barber-select">
                  <SelectValue>{(v) => shop.data?.barbers.find((b) => b.id === v)?.name ?? "Tutta la barberia"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Tutta la barberia</SelectItem>
                  {shop.data?.barbers.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className={cn("grid gap-3", kind === "giorni" && "grid-cols-2")}>
              <div>
                <Label htmlFor="cl-from" className="mb-1 text-xs">{kind === "giorni" ? "Dal" : "Giorno"}</Label>
                <Input id="cl-from" type="date" min={today} value={form.date_from} data-testid="closure-date-from"
                  onChange={(e) => setForm({ ...form, date_from: e.target.value, date_to: form.date_to < e.target.value ? e.target.value : form.date_to })} />
              </div>
              {kind === "giorni" && (
                <div>
                  <Label htmlFor="cl-to" className="mb-1 text-xs">Al (compreso)</Label>
                  <Input id="cl-to" type="date" min={form.date_from || today} value={form.date_to} data-testid="closure-date-to"
                    onChange={(e) => setForm({ ...form, date_to: e.target.value })} />
                </div>
              )}
            </div>
            {kind === "fascia" && (
              <div className="grid grid-cols-2 gap-3">
                {([["Dalle", "start"], ["Alle", "end"]] as const).map(([l, key]) => (
                  <div key={key}>
                    <p className="mb-1 text-xs text-muted-foreground">{l}</p>
                    <Select value={form[key] ?? ""} onValueChange={(v) => setForm({ ...form, [key]: v })}>
                      <SelectTrigger className="w-full" data-testid={`closure-time-${key}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{TIMES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            )}
            <div>
              <Label htmlFor="cl-reason" className="mb-1 text-xs">Motivo (facoltativo, lo vedono i clienti)</Label>
              <Input id="cl-reason" maxLength={60} placeholder={kind === "giorni" ? "Es. Ferie estive" : "Es. Pausa pranzo"} value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })} data-testid="closure-reason-input" />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="closure-cancel-button">Annulla</Button>
              <Button disabled={!valid || save.isPending} onClick={() => save.mutate(body)} data-testid="closure-save-button">
                {save.isPending && <Loader2 className="animate-spin" />} Blocca
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ClosureRow({ c, compact = false }: { c: Closure; compact?: boolean }) {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => apiDelete<void>(`/staff/closures/${c.id}`),
    onSuccess: () => {
      toast.success("Blocco rimosso: gli orari tornano prenotabili");
      void qc.invalidateQueries({ queryKey: ["closures"] });
      void qc.invalidateQueries({ queryKey: ["availability"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <li className={cn("rounded-2xl bg-card p-4 animate-rise", compact && "p-3")} data-testid={`closure-item-${c.id}`}>
      <div className="flex items-start gap-3">
        {c.start ? <Coffee className="mt-0.5 size-5 shrink-0 text-primary" /> : <CalendarOff className="mt-0.5 size-5 shrink-0 text-primary" />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{c.reason || (c.start ? "Pausa" : "Chiuso")} · <span className="font-normal text-muted-foreground">{c.barber_name ?? "Tutta la barberia"}</span></p>
          <p className="text-sm capitalize text-muted-foreground tnum">{closureWhen(c)}</p>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label="Rimuovi blocco" disabled={del.isPending}
          onClick={() => { if (window.confirm("Rimuovere questo blocco?")) del.mutate(); }} data-testid={`closure-delete-${c.id}`}>
          {del.isPending ? <Loader2 className="animate-spin" /> : compact ? <X /> : <Trash2 />}
        </Button>
      </div>
      <ConflictList items={c.conflicts} />
    </li>
  );
}

export default function ClosuresTab() {
  const q = useClosures();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4" data-testid="closures-tab">
      <p className="text-sm text-muted-foreground">Blocca ferie, chiusure o pause per un barbiere o per tutta la barberia. Gli appuntamenti già presi non vengono toccati: te li mostro qui sotto.</p>
      <Button size="lg" className="w-full" onClick={() => setOpen(true)} data-testid="closure-new-button"><Plus /> Nuovo blocco</Button>
      {q.isPending && <div className="h-24 animate-pulse rounded-2xl bg-muted" />}
      {q.data?.length === 0 && <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="closures-empty">Nessuna ferie o pausa in programma.</p>}
      <ul className="space-y-3">{q.data?.map((c) => <ClosureRow key={c.id} c={c} />)}</ul>
      {open && <ClosureDialog open={open} onOpenChange={setOpen} />}
    </div>
  );
}
