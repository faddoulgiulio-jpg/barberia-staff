import { SignIn, SignUp } from "@clerk/react";
import Logo from "@/components/Logo";

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-[radial-gradient(100%_60%_at_50%_0%,color-mix(in_srgb,var(--primary)_30%,var(--background))_0%,var(--background)_70%)] px-4 py-10">
      <Logo />
      {children}
      <p className="max-w-sm text-center text-xs text-muted-foreground" data-testid="auth-spam-hint">
        Non arriva l'email con il codice? Controlla anche <strong className="text-foreground">Spam / Posta indesiderata</strong> e
        "Promozioni". Dopo 30 secondi puoi toccare <strong className="text-foreground">"Reinvia"</strong> per riceverne uno nuovo.
      </p>
    </main>
  );
}

export function SignInPage() {
  return (
    <AuthShell>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
    </AuthShell>
  );
}

export function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
    </AuthShell>
  );
}
