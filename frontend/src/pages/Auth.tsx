import { SignIn, SignUp } from "@clerk/react";
import Logo from "@/components/Logo";

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-foreground p-12 text-background lg:flex">
        <div className="absolute -right-24 -bottom-24 size-96 rounded-full border border-primary/40" />
        <div className="absolute -right-10 -bottom-10 size-64 rounded-full border border-dashed border-primary/40" />
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-primary">Dal taglio alla barba</p>
        <div>
          <p className="text-sm uppercase tracking-[0.35em] text-background/60">L'officina</p>
          <h2 className="text-5xl font-bold tracking-tight">del barbiere</h2>
          <p className="mt-4 max-w-sm text-background/70">Scegli il servizio, il barbiere e l'orario. La tua poltrona ti aspetta.</p>
        </div>
      </aside>
      <section className="flex flex-col items-center justify-center gap-8 px-4 py-10">
        <Logo className="lg:hidden" />
        {children}
      </section>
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
