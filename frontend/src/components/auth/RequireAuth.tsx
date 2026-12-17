import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Logo from "@/components/Logo";
import ClientLayout from "@/components/ClientLayout";
import { apiPut } from "@/lib/api";
import { endSession } from "@/lib/session";
import { errMsg, useMe } from "@/lib/shop";
import type { Me, ProfileIn } from "@/lib/types";

export function ProfileForm({ me, onDone, submitLabel }: { me: Me; onDone?: () => void; submitLabel: string }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<ProfileIn>({ first_name: me.first_name, last_name: me.last_name, phone: me.phone });
  const save = useMutation({
    mutationFn: (body: ProfileIn) => apiPut<Me>("/me/profile", body),
    onSuccess: (data) => {
      qc.setQueryData(["me"], data);
      toast.success("Profilo salvato");
      onDone?.();
    },
    onError: (e) => toast.error(errMsg(e, "Controlla i dati inseriti")),
  });
  const valid = form.first_name.trim() && form.last_name.trim() && /^\+?[0-9 ]{6,20}$/.test(form.phone.trim());
  return (
    <form className="space-y-4" data-testid="profile-form" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(form); }}>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="first_name">Nome</Label>
          <Input id="first_name" data-testid="profile-first-name-input" className="h-12" value={form.first_name}
            onChange={(e) => setForm({ ...form, first_name: e.target.value })} autoComplete="given-name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="last_name">Cognome</Label>
          <Input id="last_name" data-testid="profile-last-name-input" className="h-12" value={form.last_name}
            onChange={(e) => setForm({ ...form, last_name: e.target.value })} autoComplete="family-name" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="phone">Numero di telefono</Label>
        <Input id="phone" type="tel" inputMode="tel" data-testid="profile-phone-input" className="h-12" placeholder="+39 333 123 4567"
          value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" />
      </div>
      <div className="space-y-1.5">
        <Label>Email</Label>
        <p className="rounded-lg border bg-muted px-3 py-3 text-sm text-muted-foreground" data-testid="profile-email">{me.email}</p>
      </div>
      <Button type="submit" size="lg" className="h-12 w-full" disabled={!valid || save.isPending} data-testid="profile-submit-button">
        {save.isPending && <Loader2 className="animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  );
}

function Onboarding({ me }: { me: Me }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 animate-rise" data-testid="onboarding-page">
      <Logo size="sm" className="mb-8" />
      <h1 className="text-2xl font-semibold">Completa la registrazione</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Nome, cognome e telefono servono per confermare i tuoi appuntamenti.</p>
      <ProfileForm me={me} submitLabel="Inizia a prenotare" />
      <button className="mt-6 text-sm text-muted-foreground underline-offset-4 hover:underline" data-testid="onboarding-signout-button"
        onClick={() => void endSession("/")}>Esci</button>
    </main>
  );
}

export function FullLoader() {
  return (
    <div className="grid min-h-dvh place-items-center" data-testid="page-loader">
      <Loader2 className="size-6 animate-spin text-primary" />
    </div>
  );
}

export function SignInPrompt({ text = "Accedi o registrati per continuare." }: { text?: string }) {
  const back = encodeURIComponent(window.location.pathname + window.location.search);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center animate-rise" data-testid="signin-prompt">
      <Logo />
      <span className="mt-8 grid size-12 place-items-center rounded-full bg-primary-container text-primary"><Lock className="size-5" /></span>
      <p className="mt-4 text-lg font-medium">{text}</p>
      <div className="mt-6 grid w-full gap-3">
        <Link to={`/sign-up?redirect_url=${back}`} className={buttonVariants({ size: "lg", className: "h-12" })} data-testid="prompt-signup-link">Registrati</Link>
        <Link to={`/sign-in?redirect_url=${back}`} className={buttonVariants({ size: "lg", variant: "outline", className: "h-12" })} data-testid="prompt-signin-link">Ho già un account</Link>
        <Link to="/" className="mt-2 text-sm text-muted-foreground hover:text-foreground" data-testid="prompt-home-link">Torna alla home</Link>
      </div>
    </main>
  );
}

type Mode = "public" | "auth" | "staff";

/** public: guests welcome; auth: sign-in needed; staff: staff role only. Signed-in clients must finish their profile. */
/** Guests keep the bottom navigation: they can keep exploring and sign in only when they want to. */
function GuestPrompt({ text }: { text: string }) {
  const back = encodeURIComponent(window.location.pathname + window.location.search);
  return (
    <ClientLayout>
      <div className="flex flex-col items-center px-2 py-10 text-center animate-rise" data-testid="signin-prompt">
        <span className="grid size-12 place-items-center rounded-full bg-primary-container text-primary"><Lock className="size-5" /></span>
        <p className="mt-4 text-lg font-medium" data-testid="signin-prompt-text">{text}</p>
        <p className="mt-1 text-sm text-muted-foreground">Servizi, prezzi, orari e barbieri li puoi vedere senza account.</p>
        <div className="mt-6 grid w-full gap-3">
          <Link to={`/sign-up?redirect_url=${back}`} className={buttonVariants({ size: "lg", className: "h-12" })} data-testid="prompt-signup-link">Registrati</Link>
          <Link to={`/sign-in?redirect_url=${back}`} className={buttonVariants({ size: "lg", variant: "outline", className: "h-12" })} data-testid="prompt-signin-link">Ho già un account</Link>
          <Link to="/" className="mt-2 text-sm text-muted-foreground hover:text-foreground" data-testid="prompt-home-link">Continua a guardare l'app</Link>
        </div>
      </div>
    </ClientLayout>
  );
}

export default function Gate({ mode = "auth", children, guestText = "Accedi o registrati per continuare." }:
  { mode?: Mode; children: React.ReactNode; guestText?: string }) {
  const { isSignedIn } = useAuth();
  const me = useMe();
  if (!isSignedIn) {
    if (mode === "public") return <>{children}</>;
    if (mode === "staff") return <Navigate to="/sign-in" replace />;
    return <GuestPrompt text={guestText} />;
  }
  // Public pages never block on the profile: completing it is asked only when confirming a booking.
  if (mode === "public") return <>{children}</>;
  if (me.isPending) return <FullLoader />;
  if (me.isError) {
    return (
      <div className="mx-auto max-w-md px-5 py-16 text-center" data-testid="auth-error">
        <Logo size="sm" className="mb-6 justify-center" />
        <p className="text-sm text-muted-foreground">Impossibile caricare il profilo in questo momento.</p>
        <Button className="mt-4" variant="outline" onClick={() => void me.refetch()} data-testid="auth-retry-button">Riprova</Button>
      </div>
    );
  }
  if (mode === "staff" && me.data.role !== "staff") return <Navigate to="/" replace />;
  if (me.data.role !== "staff" && !me.data.profile_complete) return <Onboarding me={me.data} />;
  return <>{children}</>;
}
