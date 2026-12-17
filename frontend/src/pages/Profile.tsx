import { LogOut } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import { ProfileForm } from "@/components/auth/RequireAuth";
import { Button } from "@/components/ui/button";
import { endSession } from "@/lib/session";
import { useMe } from "@/lib/shop";

export default function Profile() {
  const me = useMe();
  return (
    <ClientLayout>
      <h1 className="py-6 text-2xl font-semibold">Il mio profilo</h1>
      {me.data && (
        <div className="rounded-xl border bg-card p-4">
          <ProfileForm me={me.data} submitLabel="Salva modifiche" />
        </div>
      )}
      <Button variant="ghost" className="mt-6 w-full" onClick={() => void endSession("/")} data-testid="profile-signout-button">
        <LogOut /> Esci
      </Button>
    </ClientLayout>
  );
}
