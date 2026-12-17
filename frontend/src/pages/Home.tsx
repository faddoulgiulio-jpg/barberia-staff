import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CalendarClock, ChevronRight, Scissors, Sparkles } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import HeroBanner from "@/components/HeroBanner";
import PushCard from "@/components/PushCard";
import { apiGet } from "@/lib/api";
import { durLabel, euro, shortDate, useMe, useShop } from "@/lib/shop";
import type { Appointment } from "@/lib/types";

export default function Home() {
  const me = useMe();
  const shop = useShop();
  const mine = useQuery({
    queryKey: ["appointments", "mine"],
    queryFn: () => apiGet<Appointment[]>("/appointments/mine"),
    enabled: !!me.data,
  });
  const today = shop.data?.today ?? "";
  const next = (mine.data ?? [])
    .filter((a) => a.status === "confermato" && a.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];

  return (
    <ClientLayout bare>
      <HeroBanner />
      <div className="px-5">
        {me.data?.blocked && (
          <p className="mt-6 rounded-2xl bg-error-container p-4 text-sm text-on-error-container" data-testid="home-blocked-banner">
            Il tuo account è bloccato e non puoi prenotare. Contatta la barberia.
          </p>
        )}
        {me.data?.reward_ready && (
          <Link to="/tessera" data-testid="home-reward-banner"
            className="mt-6 flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
            <Sparkles className="size-5" />
            <p className="flex-1 text-sm font-medium">Tessera completa! Il prossimo taglio costa {euro(shop.data?.reward_price ?? 10)}</p>
            <ChevronRight className="size-4" />
          </Link>
        )}
        {next && (
          <Link to="/appuntamenti" data-testid="home-next-appointment"
            className="mt-6 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-container px-4 py-3 transition-colors hover:border-primary">
            <CalendarClock className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold text-on-primary-container">Prossimo appuntamento</p>
              <p className="tnum capitalize text-foreground/90">{shortDate(next.date)} · {next.start} · {next.service_name} con {next.barber_name}</p>
            </div>
            <ChevronRight className="size-4" />
          </Link>
        )}

        {me.data && <PushCard className="mt-6" text="Ricevi il promemoria il giorno prima e 30 minuti prima." />}
        {me.data && (
          <Link to="/avvisami" data-testid="home-waitlist-link"
            className="mt-4 flex items-center gap-3 rounded-2xl bg-card px-4 py-3 transition-colors hover:bg-surface-container">
            <BellRing className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">Avvisami se si libera un posto</p>
              <p className="text-muted-foreground">Scegli giorni e orari: ti mandiamo una notifica appena qualcuno disdice.</p>
            </div>
            <ChevronRight className="size-4" />
          </Link>
        )}
        <section className="mt-8" data-testid="services-section">
          {shop.isPending && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}</div>}
          {shop.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Servizi non disponibili al momento.</p>}
          <ul>
            {shop.data?.services.map((s, i) => (
              <li key={s.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                <Link to={`/prenota/${s.id}`} data-testid={`service-card-${s.id}`}
                  className="group flex items-center gap-4 border-b py-5 transition-colors hover:text-primary">
                  <Scissors className="size-7 shrink-0 text-primary" strokeWidth={1.5} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[1.05rem] font-medium">{s.name}</p>
                    <p className="text-sm text-muted-foreground">{durLabel(s.duration_min)}</p>
                  </div>
                  <span className="tnum" data-testid={`service-price-${s.id}`}>{euro(s.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </ClientLayout>
  );
}
