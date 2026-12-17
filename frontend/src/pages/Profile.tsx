import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BellRing, ChevronRight, Loader2, LogOut, Trash2 } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import PushToggle from "@/components/PushToggle";
import { ProfileForm } from "@/components/auth/RequireAuth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiDelete } from "@/lib/api";
import { endSession } from "@/lib/session";
import { errMsg, useMe } from "@/lib/shop";

export default function Profile() {
  const me = useMe();
  const [params] = useSearchParams();
  const [confirm, setConfirmRaw] = useState(params.get("elimina") === "1");
  const [typed, setTyped] = useState("");
  const setConfirm = (o: boolean) => { setConfirmRaw(o); if (!o) setTyped(""); };
  const del = useMutation({
    mutationFn: () => apiDelete<void>("/me"),
    onSuccess: async () => {
      toast.success("Account eliminato");
      await endSession("/").catch(() => window.location.assign("/"));
    },
    onError: (e) => toast.error(errMsg(e, "Impossibile eliminare l'account")),
  });
  return (
    <ClientLayout title="Il mio profilo">
      {me.data && (
        <div className="rounded-2xl bg-card p-4">
          <ProfileForm me={me.data} submitLabel="Salva modifiche" />
        </div>
      )}
      <Link to="/avvisami" data-testid="profile-alerts-link"
        className="mt-6 flex items-center gap-3 rounded-2xl bg-card p-4 transition-colors hover:bg-surface-container">
        <BellRing className="size-5 text-primary" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Avvisi</span>
          <span className="block text-xs text-muted-foreground">Le tue richieste "avvisami se si libera un posto"</span></span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
      <PushToggle className="mt-3" />
      <Button variant="outline" size="lg" className="mt-6 h-12 w-full" onClick={() => void endSession("/")} data-testid="profile-signout-button">
        <LogOut /> Esci
      </Button>
      <section id="elimina" className="mt-8 rounded-2xl border border-destructive/40 bg-error-container/40 p-4" data-testid="profile-delete-section">
        <p className="font-semibold text-destructive">Elimina account</p>
        <p className="mt-1 text-sm text-muted-foreground">Cancella per sempre profilo, tessera fedeltà, avvisi e messaggi e annulla i tuoi appuntamenti futuri.</p>
        <Button variant="destructive" size="lg" className="mt-4 h-12 w-full" onClick={() => setConfirm(true)} data-testid="profile-delete-account-button">
          <Trash2 /> Elimina account
        </Button>
      </section>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent data-testid="delete-account-dialog">
          <DialogHeader>
            <DialogTitle>Eliminare l'account?</DialogTitle>
            <DialogDescription>
              Verranno annullati i tuoi appuntamenti futuri e cancellati profilo, tessera fedeltà e messaggi. L'operazione non si può annullare.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="del-confirm">Per confermare scrivi <strong>ELIMINA</strong></Label>
            <Input id="del-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="delete-account-confirm-input" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} data-testid="delete-account-cancel-button">Annulla</Button>
            <Button variant="destructive" disabled={del.isPending || typed.trim().toUpperCase() !== "ELIMINA"} onClick={() => del.mutate()} data-testid="delete-account-confirm-button">
              {del.isPending && <Loader2 className="animate-spin" />} Elimina definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ClientLayout>
  );
}
