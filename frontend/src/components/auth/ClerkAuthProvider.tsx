import { useEffect, useLayoutEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider, useAuth } from "@clerk/react";
import { beginSession, configureAuthSession } from "@/lib/session";

const appearance = {
  variables: {
    colorPrimary: "#8a9a5b",
    colorPrimaryForeground: "#121212",
    colorBackground: "#212121",
    colorForeground: "#f4f1ea",
    colorMutedForeground: "#a8a39a",
    colorInput: "#2a2a2a",
    colorInputForeground: "#f4f1ea",
    colorBorder: "rgba(255,255,255,0.12)",
    fontFamily: "'Outfit Variable', sans-serif",
    borderRadius: "12px",
  },
};

const localization = {
  formButtonPrimary: "Continua",
  dividerText: "oppure",
  formFieldLabel__emailAddress: "Indirizzo email",
  formFieldLabel__password: "Password",
  formFieldInputPlaceholder__emailAddress: "La tua email",
  formFieldInputPlaceholder__password: "La tua password",
  formFieldAction__forgotPassword: "Password dimenticata?",
  signIn: {
    emailCode: {
      title: "Controlla la tua email",
      subtitle: "Ti abbiamo inviato un codice: guarda anche in Spam / Posta indesiderata",
      formTitle: "Codice di accesso",
      resendButton: "Non hai ricevuto il codice? Reinvia email",
    },
    forgotPassword: {
      title: "Reimposta la password",
      subtitle: "Ti abbiamo inviato un codice: guarda anche in Spam / Posta indesiderata",
      formTitle: "Codice di verifica",
      resendButton: "Non hai ricevuto il codice? Reinvia email",
    },
    start: {
      title: "Accedi",
      subtitle: "Bentornato a {{applicationName}}",
      actionText: "Non hai un account?",
      actionLink: "Registrati",
    },
    password: {
      title: "Inserisci la password",
      subtitle: "per continuare su {{applicationName}}",
      actionLink: "Usa un altro metodo",
    },
  },
  formResendCodeLink: "Reinvia email",
  signUp: {
    start: {
      title: "Crea il tuo account",
      subtitle: "Registrati per prenotare da {{applicationName}}",
      actionText: "Hai già un account?",
      actionLink: "Accedi",
    },
    emailCode: {
      title: "Verifica la tua email",
      subtitle: "Ti abbiamo inviato un codice: controlla anche Spam / Posta indesiderata",
      formTitle: "Codice di verifica",
      resendButton: "Non hai ricevuto il codice? Reinvia email",
    },
  },
  userButton: { action__signOut: "Esci", action__manageAccount: "Gestisci account" },
};

interface ClerkCfg { enabled: boolean; publishable_key: string; proxy_url: string }

// Registers getToken/signOut for lib/api + lib/session and resets the cache on account switch.
function AuthBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, sessionId, getToken, signOut } = useAuth();
  const [readySession, setReadySession] = useState<typeof sessionId>();
  useLayoutEffect(() => {
    if (!isLoaded) return;
    configureAuthSession({ getToken, signOut: (redirectUrl) => signOut({ redirectUrl }) });
    if (readySession === sessionId) return;
    if (readySession !== undefined) beginSession();
    setReadySession(sessionId);
  }, [isLoaded, sessionId, readySession, getToken, signOut]);
  return isLoaded && sessionId !== undefined && readySession === sessionId ? <>{children}</> : null;
}

export default function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<ClerkCfg | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0): Promise<void> => {
      try {
        const cfg = (await (await fetch("/api/clerk/config")).json()) as ClerkCfg;
        if (cfg.enabled) {
          if (!cancelled) setConfig(cfg);
          return;
        }
      } catch {
        /* retry below */
      }
      if (cancelled) return;
      if (attempt >= 20) {
        setUnavailable(true);
        return;
      }
      setTimeout(() => void load(attempt + 1), 1500);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable)
    return <p className="p-6 text-sm">Accesso momentaneamente non disponibile. Ricarica la pagina per riprovare.</p>;
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      localization={localization}
      routerPush={(to: string) => navigate(to)}
      routerReplace={(to: string) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      <AuthBridge>{children}</AuthBridge>
    </ClerkProvider>
  );
}
