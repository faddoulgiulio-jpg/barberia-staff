import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, Clock, MapPin } from "lucide-react";
import Logo from "@/components/Logo";
import ClientLayout from "@/components/ClientLayout";
import { apiGet } from "@/lib/api";
import { euro, shortDate, useMe, useShop, WEEKDAYS } from "@/lib/shop";
import type { Appointment } from "@/lib/types";

export default function Home() {
  const me = useMe();
  const shop = useShop();
  const mine = useQuery({ queryKey: ["appointments", "mine"], queryFn: () => apiGet<Appointment[]>("/appointments/mine") });
  const today = shop.data?.today ?? "";
  const [params] = useSearchParams();
  if (me.data?.role === "staff" && params.get("vista") !== "cliente") return <Navigate to="/staff" replace />;
  const next = (mine.data ?? [])
    .filter((a) => a.status === "confermato" && a.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];

  return (
    <ClientLayout>
      <section className="pt-10 pb-8 animate-rise" data-testid="home-hero">
        <Logo />
        <p className="mt-6 text-center text-lg" data-testid="home-greeting">
          Ciao <span className="font-semibold">{me.data?.first_name}</span>, cosa facciamo oggi?
        </p>
      </section>

      {next && (
        <Link to="/appuntamenti" data-testid="home-next-appointment"
          className="mb-6 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary-container px-4 py-3 text-on-primary-container transition-colors hover:border-primary">
          <CalendarClock className="size-5 shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">Prossimo appuntamento</p>
            <p className="tnum capitalize">{shortDate(next.date)} · {next.start} · {next.service_name} con {next.barber_name}</p>
          </div>
          <ChevronRight className="size-4" />
        </Link>
      )}

      <section data-testid="services-section">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-lg font-semibold">I nostri servizi</h2>
          <span className="text-xs text-muted-foreground">Tocca per prenotare</span>
        </div>
        {shop.isPending && (
          <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />)}</div>
        )}
        {shop.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Servizi non disponibili al momento.</p>}
        <ul className="space-y-3">
          {shop.data?.services.map((s, i) => (
            <li key={s.id} className="animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
              <Link to={`/prenota/${s.id}`} data-testid={`service-card-${s.id}`}
                className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition-[border-color,background-color] duration-150 hover:border-primary hover:bg-primary-container/40">
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-surface-container text-lg font-bold text-primary tnum">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{s.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground tnum">
                    <Clock className="size-3.5" /> {s.duration_min} min
                  </p>
                </div>
                <span className="text-lg font-semibold tnum" data-testid={`service-price-${s.id}`}>{euro(s.price)}</span>
                <ChevronRight className="size-5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {shop.data && (
        <section className="mt-10 rounded-xl border bg-card p-4 text-sm" data-testid="home-hours">
          <p className="mb-3 flex items-center gap-2 font-semibold"><MapPin className="size-4 text-primary" /> Orari di apertura</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            {shop.data.hours.days.map((d) => (
              <div key={d.weekday} className="contents">
                <dt className="text-muted-foreground">{WEEKDAYS[d.weekday]}</dt>
                <dd className="tnum text-right">{d.ranges.length ? d.ranges.map((r) => `${r.start}–${r.end}`).join("  ·  ") : "Chiuso"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </ClientLayout>
  );
}
