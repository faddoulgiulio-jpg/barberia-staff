import { useEffect, useState } from "react";
import { BellRing, Check, Loader2, Share } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { currentSubscription, enablePush, isIos, isStandalone, pushSupported } from "@/lib/push";
import { cn } from "@/lib/utils";

/** Lets a signed-in user turn on notifications for this device (they arrive with the app closed). */
export default function PushCard({ text, className, hideWhenOn = false }: { text: string; className?: string; hideWhenOn?: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void currentSubscription().then((s) => { if (alive) setOn(!!s && Notification.permission === "granted"); }).catch(() => alive && setOn(false));
    return () => { alive = false; };
  }, []);
  const iosNeedsInstall = isIos() && !isStandalone();
  if (on === null || (on && hideWhenOn)) return null;
  if (!pushSupported() && !iosNeedsInstall) return null;
  return (
    <div className={cn("rounded-2xl border border-primary/30 bg-primary-container p-4", className)} data-testid="push-card">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-on-primary-container">{on ? "Notifiche attive su questo dispositivo" : "Attiva le notifiche"}</p>
          {!on && (iosNeedsInstall ? (
            <p className="mt-1 text-foreground/85">Su iPhone: tocca <Share className="inline size-3.5" /> Condividi → "Aggiungi alla schermata Home", apri l'app da lì e attiva le notifiche.</p>
          ) : <p className="mt-1 text-foreground/85">{text}</p>)}
        </div>
        {on ? <Check className="size-5 text-primary" /> : !iosNeedsInstall && (
          <Button size="sm" disabled={busy} data-testid="push-enable-button" onClick={async () => {
            setBusy(true);
            try {
              const r = await enablePush();
              if (r === "ok") { setOn(true); toast.success("Notifiche attivate"); }
              else if (r === "denied") toast.error("Permesso negato: abilita le notifiche nelle impostazioni del browser");
              else toast.error("Questo browser non supporta le notifiche");
            } catch { toast.error("Impossibile attivare le notifiche"); }
            finally { setBusy(false); }
          }}>{busy ? <Loader2 className="animate-spin" /> : "Attiva"}</Button>
        )}
      </div>
    </div>
  );
}
