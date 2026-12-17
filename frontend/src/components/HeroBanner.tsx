import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, LayoutGrid, UserRound } from "lucide-react";
import Logo from "@/components/Logo";
import { useMe, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";

// Big banner with shop photos rotating automatically, greeting, profile and messages.
export default function HeroBanner() {
  const shop = useShop();
  const me = useMe();
  const photos = shop.data?.photos ?? [];
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (photos.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % photos.length), 4500);
    return () => clearInterval(t);
  }, [photos.length]);
  const current = photos.length ? idx % photos.length : 0;
  const signedIn = !!me.data;

  return (
    <section className="relative h-[58dvh] min-h-[380px] overflow-hidden rounded-b-[2.5rem] bg-[radial-gradient(120%_80%_at_50%_0%,color-mix(in_srgb,var(--primary)_35%,var(--background))_0%,var(--background)_70%)]" data-testid="hero-banner">
      {photos.map((p, i) => (
        <img key={p.id} src={p.url} alt="" data-testid={`hero-photo-${i}`}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-1000", i === current ? "opacity-100" : "opacity-0")} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-primary/70" />

      <div className="relative z-10 flex items-center gap-4 px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
        <Link to={signedIn ? "/profilo" : "/sign-in"} aria-label="Profilo" data-testid="hero-profile-button"
          className="grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-white/90 bg-black/50 backdrop-blur transition-colors hover:border-primary">
          <UserRound className="size-7" strokeWidth={1.6} />
        </Link>
        <p className="min-w-0 flex-1 text-[1.65rem] leading-tight font-light text-white" data-testid="home-greeting">
          Ciao<br />
          <span className="font-normal">{signedIn && me.data?.first_name ? `${me.data.first_name} ${me.data.last_name}` : "benvenuto"}</span>
        </p>
        {signedIn ? (
          <Link to="/messaggi" aria-label="Messaggi" data-testid="hero-messages-button"
            className="relative grid size-12 place-items-center rounded-full bg-black/40 backdrop-blur transition-colors hover:bg-black/60">
            <Bell className="size-6 text-white" strokeWidth={1.6} />
            {!!me.data?.unread && (
              <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground" data-testid="hero-unread-badge">
                {me.data.unread}
              </span>
            )}
          </Link>
        ) : (
          <Link to="/sign-in" className="rounded-full bg-black/50 px-4 py-2 text-sm font-medium text-white backdrop-blur hover:bg-black/70" data-testid="hero-signin-link">Accedi</Link>
        )}
      </div>

      {me.data?.role === "staff" && (
        <div className="relative z-10 mt-3 px-5">
          <Link to="/staff" data-testid="hero-staff-agenda-link"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]">
            <LayoutGrid className="size-4" /> Vai all'agenda staff
          </Link>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-8 z-10 flex flex-col items-center">
        <Logo />
        {photos.length > 1 && (
          <div className="mt-4 flex gap-1.5" data-testid="hero-dots">
            {photos.map((p, i) => (
              <button key={p.id} type="button" aria-label={`Foto ${i + 1}`} onClick={() => setIdx(i)}
                className={cn("h-1.5 rounded-full bg-white/80 transition-[width,opacity]", i === current ? "w-6" : "w-1.5 opacity-50")} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
