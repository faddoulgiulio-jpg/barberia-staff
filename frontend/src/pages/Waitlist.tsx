import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { it } from "date-fns/locale";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellPlus, CalendarDays, Clock, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import PushCard from "@/components/PushCard";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errMsg, fmtMin, shortDate, toDate, toIso, useShop, WEEKDAYS } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { WaitlistIn, WaitlistItem } from "@/lib/types";

const BANDS = [
  { id: "mattina", label: "Mattina", from: "08:00", to: "13:30" },
  { id: "pomeriggio", label: "Pomeriggio", from: "13:30", to: "21:00" },
  { id: "tutto", label: "Tutto il giorno", from: "08:00", to: "21:00" },
] as const;
const TIMES = Array.from({ length: (21 - 7) * 4 + 1 }, (_, i) => fmtMin(7 * 60 + i * 15));
const ANY = "any";

const bandLabel = (f: string, t: string) => BANDS.find((b) => b.from === f && b.to === t)?.label ?? `dalle ${f} alle ${t}`;
const daysLabel = (w: WaitlistIn) => [
  ...w.weekdays.map((d) => `ogni ${WEEKDAYS[d].toLowerCase()}`),
  ...w.dates.map((d) => shortDate(d)),
].join(", ");

function WaitlistForm({ initial, onDone }: { initial: (WaitlistIn & { id?: string }) | null; onDone: () => void }) {
  const shop = useShop();
  const qc = useQueryClient();
  const today = shop.data?.today ?? "";
  const [mode, setMode] = useState<"settimana" | "date">(initial?.dates.length ? "date" : "settimana");
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? []);
  const [dates, setDates] = useState<string[]>(initial?.dates ?? []);
  const [from, setFrom] = useState(initial?.time_from ?? "08:00");
  const [to, setTo] = useState(initial?.time_to ?? "13:30");
  const [service, setService] = useState(initial?.service_id ?? ANY);
  const [barber, setBarber] = useState(initial?.barber_id ?? ANY);
  const band = BANDS.find((b) => b.from === from && b.to === to)?.id ?? "custom";
  const closed = shop.data?.hours.days.filter((d) => d.ranges.length === 0).map((d) => d.weekday) ?? [];

  const save = useMutation({
    mutationFn: (body: WaitlistIn) => initial?.id ? apiPut<WaitlistItem>(`/waitlist/${initial.id}`, body) : apiPost<WaitlistItem>("/waitlist", body),
    onSuccess: () => {
      toast.success(initial?.id ? "Richiesta aggiornata" : "Fatto! Ti avvisiamo appena si libera un posto");
      void qc.invalidateQueries({ queryKey: ["waitlist"] });
      onDone();
    },
    onError: (e) => toast.error(errMsg(e, "Salvataggio non riuscito")),
  });
  const body: WaitlistIn = {
    weekdays: mode === "settimana" ? weekdays : [], dates: mode === "date" ? dates.filter((d) => d >= today) : [],
    time_from: from, time_to: to, service_id: service === ANY ? null : service, barber_id: barber === ANY ? null : barber,
  };
  const valid = (body.weekdays.length || body.dates.length) && from < to;

  return (
    <div className="space-y-5" data-testid="waitlist-form">
      <div>
        <Label className="mb-2 flex items-center gap-1.5"><CalendarDays className="size-4" />Quali giorni?</Label>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1">
          {(["settimana", "date"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} data-testid={`waitlist-mode-${m}`} aria-pressed={mode === m}
              className={cn("rounded-lg py-2 text-sm font-medium transition-colors duration-150", mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              {m === "settimana" ? "Giorni della settimana" : "Date precise"}
            </button>
          ))}
        </div>
        {mode === "settimana" ? (
          <div className="flex flex-wrap gap-2" data-testid="waitlist-weekdays">
            {WEEKDAYS.map((w, i) => {
              const on = weekdays.includes(i);
              return (
                <button key={w} type="button" disabled={closed.includes(i)} data-testid={`waitlist-weekday-${i}`} aria-pressed={on}
                  onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== i) : [...weekdays, i])}
                  className={cn("rounded-full border px-3.5 py-2 text-sm transition-[background-color,border-color] duration-150 disabled:opacity-30",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60")}>
                  {w.slice(0, 3)}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex justify-center rounded-xl border" data-testid="waitlist-calendar">
            <Calendar mode="multiple" locale={it} weekStartsOn={1} selected={dates.map(toDate)} onSelect={(ds) => setDates((ds ?? []).map(toIso).slice(0, 31))}
              disabled={(d) => toIso(d) < today || closed.includes((d.getDay() + 6) % 7)} />
          </div>
        )}
      </div>

      <div>
        <Label className="mb-2 flex items-center gap-1.5"><Clock className="size-4" />Fascia oraria</Label>
        <div className="flex flex-wrap gap-2">
          {BANDS.map((b) => (
            <button key={b.id} type="button" data-testid={`waitlist-band-${b.id}`} aria-pressed={band === b.id}
              onClick={() => { setFrom(b.from); setTo(b.to); }}
              className={cn("rounded-full border px-3.5 py-2 text-sm transition-[background-color,border-color] duration-150",
                band === b.id ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60")}>{b.label}</button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {([["Dalle", from, setFrom, "from"], ["Alle", to, setTo, "to"]] as const).map(([l, v, set, id]) => (
            <div key={id}>
              <p className="mb-1 text-xs text-muted-foreground">{l}</p>
              <Select value={v} onValueChange={(x) => set(x)}>
                <SelectTrigger className="w-full" data-testid={`waitlist-time-${id}`}><SelectValue /></SelectTrigger>
                <SelectContent>{TIMES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ))}
        </div>
        {from >= to && <p className="mt-1 text-xs text-destructive">L'orario di inizio deve essere prima della fine.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Servizio (facoltativo)</p>
          <Select value={service} onValueChange={setService}>
            <SelectTrigger className="w-full" data-testid="waitlist-service-select">
              <SelectValue>{(v) => shop.data?.services.find((x) => x.id === v)?.name ?? "Qualsiasi"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Qualsiasi</SelectItem>
              {shop.data?.services.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Barbiere (facoltativo)</p>
          <Select value={barber} onValueChange={setBarber}>
            <SelectTrigger className="w-full" data-testid="waitlist-barber-select">
              <SelectValue>{(v) => shop.data?.barbers.find((x) => x.id === v)?.name ?? "Qualsiasi"}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Qualsiasi</SelectItem>
              {shop.data?.barbers.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} data-testid="waitlist-form-cancel">Annulla</Button>
        <Button disabled={!valid || save.isPending} onClick={() => save.mutate(body)} data-testid="waitlist-form-save">
          {save.isPending && <Loader2 className="animate-spin" />} {initial?.id ? "Salva modifiche" : "Avvisami"}
        </Button>
      </DialogFooter>
    </div>
  );
}

export default function Waitlist() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["waitlist"], queryFn: () => apiGet<WaitlistItem[]>("/waitlist/mine") });
  // Arriving from the "nessun posto libero" banner: ?nuovo=1&data=&da=&a=&servizio=&barbiere= opens a prefilled request.
  const [params, setParams] = useSearchParams();
  const [prefill] = useState<WaitlistIn | null>(() => {
    if (params.get("nuovo") !== "1") return null;
    const d = params.get("data") ?? "";
    const hhmm = /^\d{2}:\d{2}$/;
    return {
      dates: /^\d{4}-\d{2}-\d{2}$/.test(d) ? [d] : [], weekdays: [],
      time_from: hhmm.test(params.get("da") ?? "") ? params.get("da")! : "08:00",
      time_to: hhmm.test(params.get("a") ?? "") ? params.get("a")! : "21:00",
      service_id: params.get("servizio") || null, barber_id: params.get("barbiere") || null,
    };
  });
  const [editing, setEditingRaw] = useState<WaitlistItem | "new" | null>(prefill ? "new" : null);
  const setEditing = (v: WaitlistItem | "new" | null) => {
    setEditingRaw(v);
    if (!v && params.get("nuovo")) setParams({}, { replace: true });
  };
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/waitlist/${id}`),
    onSuccess: () => { toast.success("Richiesta eliminata"); void qc.invalidateQueries({ queryKey: ["waitlist"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <ClientLayout title="Avvisami se si libera un posto">
      <p className="text-sm text-muted-foreground">
        Scegli giorni e fascia oraria che preferisci: se qualcuno disdice o sposta un appuntamento in quel momento, ti mandiamo subito una notifica.
        Toccandola arrivi alla prenotazione di quell'orario. Vince chi prenota per primo.
      </p>
      <PushCard className="mt-4" text="Senza notifiche non possiamo avvisarti quando si libera un posto." />
      <Button className="mt-5 w-full" size="lg" onClick={() => setEditing("new")} data-testid="waitlist-new-button">
        <BellPlus /> Nuova richiesta di avviso
      </Button>
      <ul className="mt-6 space-y-3" data-testid="waitlist-list">
        {q.isPending && [0, 1].map((i) => <li key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}
        {q.data?.length === 0 && (
          <li className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="waitlist-empty">Nessuna richiesta attiva.</li>
        )}
        {q.data?.map((w) => (
          <li key={w.id} className="rounded-2xl bg-card p-4 animate-rise" data-testid={`waitlist-item-${w.id}`}>
            <p className="font-semibold first-letter:uppercase" data-testid={`waitlist-item-days-${w.id}`}>{daysLabel(w)}</p>
            <p className="text-sm text-muted-foreground">{bandLabel(w.time_from, w.time_to)} · {w.service_name ?? "qualsiasi servizio"} · {w.barber_name ?? "qualsiasi barbiere"}</p>
            {w.notified_count > 0 && <p className="mt-1 text-xs text-primary">Ti abbiamo avvisato {w.notified_count} {w.notified_count === 1 ? "volta" : "volte"}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(w)} data-testid={`waitlist-edit-${w.id}`}><Pencil /> Modifica</Button>
              <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={del.isPending}
                onClick={() => { if (window.confirm("Eliminare questa richiesta?")) del.mutate(w.id); }} data-testid={`waitlist-delete-${w.id}`}>
                <Trash2 /> Elimina
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto" data-testid="waitlist-dialog">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nuova richiesta" : "Modifica richiesta"}</DialogTitle>
            <DialogDescription>Ti avvisiamo solo per gli orari che scegli qui.</DialogDescription>
          </DialogHeader>
          {editing && <WaitlistForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? (params.get("nuovo") === "1" ? prefill : null) : editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </ClientLayout>
  );
}
