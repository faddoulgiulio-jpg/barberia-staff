import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Save, Send } from "lucide-react";
import { toast } from "sonner";
import PushToggle from "@/components/PushToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { errMsg } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { NotifSetting, NotifSettingIn, NotifTestResult } from "@/lib/types";

const VAR_HELP: Record<string, string> = {
  "{nome}": "nome del cliente", "{cliente}": "nome e cognome", "{servizio}": "servizio", "{barbiere}": "barbiere",
  "{giorno}": "giorno", "{ora}": "orario", "{prima}": "orario precedente (spostamenti)", "{azione}": "spostato / annullato",
};
const hoursLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} ore${m % 60 ? ` e ${m % 60} min` : ""}` : `${m} minuti`);

function NotifCard({ n }: { n: NotifSetting }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<NotifSettingIn>({ enabled: n.enabled, title: n.title, body: n.body, offset_min: n.offset_min });
  const dirty = form.enabled !== n.enabled || form.title !== n.title || form.body !== n.body || form.offset_min !== n.offset_min;
  const save = useMutation({
    mutationFn: (body: NotifSettingIn) => apiPut<NotifSetting>(`/staff/notification-settings/${n.key}`, body),
    onSuccess: (r) => { toast.success(`"${r.label}" salvata`); void qc.invalidateQueries({ queryKey: ["notif-settings"] }); },
    onError: (e) => toast.error(errMsg(e, "Salvataggio non riuscito")),
  });
  const test = useMutation({
    mutationFn: () => apiPost<NotifTestResult>(`/staff/notification-settings/${n.key}/test`),
    onSuccess: (r) => {
      const total = r.web + r.native;
      if (total) toast.success(`Test inviato a ${total} ${total === 1 ? "dispositivo" : "dispositivi"}`, { description: `${r.title} — ${r.body}` });
      else toast.warning("Nessun tuo dispositivo ha le notifiche attive: attivale qui sopra e riprova", { description: `${r.title} — ${r.body}` });
    },
    onError: (e) => toast.error(errMsg(e, "Invio test non riuscito")),
  });
  const k = n.key;
  return (
    <li className={cn("rounded-2xl bg-card p-4 transition-opacity duration-200", !form.enabled && "opacity-70")} data-testid={`notif-card-${k}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">
            {k === "cancel_staff" && <AlertTriangle className="size-4 text-destructive" />}{n.label}
          </p>
          <p className="text-xs text-muted-foreground">{n.audience === "staff" ? "A voi dello staff" : "Al cliente"} · {n.description}</p>
        </div>
        <button type="button" role="switch" aria-checked={form.enabled} data-testid={`notif-toggle-${k}`}
          onClick={() => setForm({ ...form, enabled: !form.enabled })}
          className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", form.enabled ? "bg-primary" : "bg-surface-container")}>
          <span className={cn("absolute top-1 left-1 size-5 rounded-full bg-foreground transition-transform duration-200", form.enabled && "translate-x-5 bg-primary-foreground")} />
        </button>
      </div>
      <div className="mt-4 space-y-3">
        <div>
          <Label htmlFor={`t-${k}`} className="mb-1 text-xs">Titolo</Label>
          <Input id={`t-${k}`} value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid={`notif-title-${k}`} />
        </div>
        <div>
          <Label htmlFor={`b-${k}`} className="mb-1 text-xs">Testo</Label>
          <Textarea id={`b-${k}`} value={form.body} maxLength={240} rows={2} onChange={(e) => setForm({ ...form, body: e.target.value })} data-testid={`notif-body-${k}`} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {n.variables.map((v) => (
              <button key={v} type="button" title={VAR_HELP[v]} data-testid={`notif-var-${k}-${v.slice(1, -1)}`}
                onClick={() => setForm({ ...form, body: `${form.body}${form.body.endsWith(" ") ? "" : " "}${v}`.slice(0, 240) })}
                className="rounded-full bg-surface-container px-2.5 py-1 font-mono text-[11px] transition-colors hover:bg-primary hover:text-primary-foreground">{v}</button>
            ))}
          </div>
        </div>
        {n.offset_range && (
          <div>
            <Label htmlFor={`o-${k}`} className="mb-1 text-xs">Quanto prima (minuti, da {n.offset_range[0]} a {n.offset_range[1]})</Label>
            <div className="flex items-center gap-3">
              <Input id={`o-${k}`} type="number" inputMode="numeric" className="w-28" min={n.offset_range[0]} max={n.offset_range[1]} step={5}
                value={form.offset_min ?? ""} onChange={(e) => setForm({ ...form, offset_min: e.target.value ? Number(e.target.value) : null })}
                data-testid={`notif-offset-${k}`} />
              <span className="text-sm text-muted-foreground">{form.offset_min ? `= ${hoursLabel(form.offset_min)} prima` : ""}</span>
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button variant="outline" size="sm" disabled={test.isPending} onClick={() => test.mutate()} data-testid={`notif-test-${k}`}>
            {test.isPending ? <Loader2 className="animate-spin" /> : <Send />} Invia notifica di test
          </Button>
          <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate(form)} data-testid={`notif-save-${k}`}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Salva
          </Button>
        </div>
      </div>
    </li>
  );
}

export default function NotifSettingsTab() {
  const q = useQuery({ queryKey: ["notif-settings"], queryFn: () => apiGet<NotifSetting[]>("/staff/notification-settings") });
  return (
    <div className="space-y-4" data-testid="notif-settings-tab">
      <PushToggle />
      <p className="text-xs text-muted-foreground">
        Le variabili tra parentesi graffe vengono sostituite in automatico (es. {"{nome}"} → Mario). Il test arriva solo ai tuoi dispositivi con le notifiche attive, anche se la notifica è spenta.
      </p>
      {q.isPending && <div className="h-40 animate-pulse rounded-2xl bg-muted" />}
      {q.isError && <p className="text-sm text-muted-foreground">Impostazioni non disponibili.</p>}
      <ul className="space-y-3">{q.data?.map((n) => <NotifCard key={`${n.key}-${n.title}-${n.body}-${n.enabled}-${n.offset_min}`} n={n} />)}</ul>
    </div>
  );
}
