import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BellRing, ChevronRight, Loader2, LogOut, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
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
  const [confirm, setConfirm] = useState(false);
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
      <Button variant="ghost" className="mt-3 w-full text-destructive hover:text-destructive" onClick={() => setConfirm(true)} data-testid="profile-delete-account-button">
        <Trash2 /> Elimina account
      </Button>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent data-testid="delete-account-dialog">
          <DialogHeader>
            <DialogTitle>Eliminare l'account?</DialogTitle>
            <DialogDescription>
              Verranno annullati i tuoi appuntamenti futuri e cancellati profilo, tessera fedeltà e messaggi. L'operazione non si può annullare.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} data-testid="delete-account-cancel-button">Annulla</Button>
            <Button variant="destructive" disabled={del.isPending} onClick={() => del.mutate()} data-testid="delete-account-confirm-button">
              {del.isPending && <Loader2 className="animate-spin" />} Elimina definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ClientLayout>
  );
}
