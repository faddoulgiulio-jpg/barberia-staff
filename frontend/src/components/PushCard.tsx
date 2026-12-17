import { useEffect, useState } from "react";
import { BellRing, Loader2, Share } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isNativeApp, postNative } from "@/lib/native";
import { BANNER_DONE_KEY, enablePush, pushStatus, type PushStatus } from "@/lib/push";
import { cn } from "@/lib/utils";

/** Banner shown only until the user grants notification permission; then it never comes back
 *  (the on/off switch stays in the profile / staff settings). */
export default function PushCard({ text, className }: { text: string; className?: string }) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void pushStatus().then((s) => {
      if (!alive) return;
      if (s === "on") localStorage.setItem(BANNER_DONE_KEY, "1");
      setStatus(s);
    }).catch(() => alive && setStatus("unsupported"));
    return () => { alive = false; };
  }, []);
  if (!status || status === "on" || status === "unsupported" || localStorage.getItem(BANNER_DONE_KEY) === "1") return null;
  const denied = status === "denied";
  return (
    <div className={cn("rounded-2xl border border-primary/30 bg-primary-container p-4 animate-rise", className)} data-testid="push-card">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-on-primary-container">{denied ? "Notifiche bloccate" : "Attiva le notifiche"}</p>
          <p className="mt-1 text-foreground/85" data-testid="push-card-text">
            {status === "needs-install"
              ? <>Su iPhone: tocca <Share className="inline size-3.5" /> Condividi → "Aggiungi alla schermata Home", apri l'app da lì e attiva le notifiche.</>
              : denied ? "Le hai disattivate: riattivale dalle impostazioni del telefono o del browser." : text}
          </p>
        </div>
        {denied && isNativeApp() ? (
          <Button size="sm" variant="outline" data-testid="push-open-settings-button" onClick={() => postNative({ type: "open-settings" })}>Impostazioni</Button>
        ) : status === "off" && (
          <Button size="sm" disabled={busy} data-testid="push-enable-button" onClick={async () => {
            setBusy(true);
            try {
              const r = await enablePush();
              if (r === "ok") { localStorage.setItem(BANNER_DONE_KEY, "1"); setStatus("on"); toast.success("Notifiche attivate"); }
              else if (r === "denied") { setStatus(await pushStatus()); toast.error("Permesso negato: abilita le notifiche nelle impostazioni"); }
              else toast.error("Questo dispositivo non supporta le notifiche");
            } catch { toast.error("Impossibile attivare le notifiche"); }
            finally { setBusy(false); }
          }}>{busy ? <Loader2 className="animate-spin" /> : "Attiva"}</Button>
        )}
      </div>
    </div>
  );
}
