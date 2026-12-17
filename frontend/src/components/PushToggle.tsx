import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { disablePush, enablePush, pushStatus, type PushStatus } from "@/lib/push";
import { cn } from "@/lib/utils";

/** Permanent on/off switch for notifications on this device (profile and staff settings). */
export default function PushToggle({ className }: { className?: string }) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushStatus().then(setStatus).catch(() => setStatus("unsupported")); }, []);
  const on = status === "on";
  const hint = status === "denied" ? "Bloccate: riattivale dalle impostazioni del telefono"
    : status === "needs-install" ? "Su iPhone aggiungi prima l'app alla schermata Home"
      : status === "unsupported" ? "Non supportate su questo dispositivo"
        : on ? "Promemoria e avvisi arrivano anche ad app chiusa" : "Disattivate su questo dispositivo";
  const disabled = busy || !status || status === "unsupported" || status === "needs-install";
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl bg-card p-4", className)} data-testid="push-toggle-card">
      {on ? <Bell className="size-5 text-primary" /> : <BellOff className="size-5 text-muted-foreground" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Notifiche su questo dispositivo</p>
        <p className="text-xs text-muted-foreground" data-testid="push-toggle-hint">{hint}</p>
      </div>
      {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      <button type="button" role="switch" aria-checked={on} disabled={disabled} data-testid="push-toggle-switch"
        onClick={async () => {
          setBusy(true);
          try {
            if (on) { await disablePush(); toast.success("Notifiche disattivate"); }
            else {
              const r = await enablePush();
              if (r === "ok") toast.success("Notifiche attivate");
              else toast.error(r === "denied" ? "Permesso negato: abilitale dalle impostazioni" : "Non supportate su questo dispositivo");
            }
            setStatus(await pushStatus());
          } catch { toast.error("Operazione non riuscita"); }
          finally { setBusy(false); }
        }}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40",
          on ? "bg-primary" : "bg-surface-container")}>
        <span className={cn("absolute top-1 left-1 size-5 rounded-full bg-foreground transition-transform duration-200", on && "translate-x-5 bg-primary-foreground")} />
      </button>
    </div>
  );
}
