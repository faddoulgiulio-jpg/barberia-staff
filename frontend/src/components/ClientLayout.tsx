import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { CalendarCheck, Home as HomeIcon, Info, Plus, Ticket, Bell } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { durLabel, euro, useMe, useShop } from "@/lib/shop";

const LEFT = [
  { to: "/", label: "Home", icon: HomeIcon, id: "home" },
  { to: "/appuntamenti", label: "Prenotazioni", icon: CalendarCheck, id: "bookings" },
];
const RIGHT = [
  { to: "/tessera", label: "Tessera", icon: Ticket, id: "loyalty" },
  { to: "/info", label: "Info", icon: Info, id: "info" },
];

function Tab({ t }: { t: (typeof LEFT)[number] }) {
  return (
    <NavLink to={t.to} end data-testid={`nav-${t.id}-tab`}
      className={({ isActive }) => cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
        isActive ? "text-primary" : "text-foreground/80 hover:text-foreground")}>
      {({ isActive }) => (
        <>
          <t.icon className="size-6" strokeWidth={1.6} />
          {t.label}
          {isActive && <span className="absolute bottom-0 h-1 w-8 rounded-t-full bg-primary" />}
        </>
      )}
    </NavLink>
  );
}

/** Sheet listing services: the center "+" button and other "Prenota" entries open it. */
export function ServicePicker({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const shop = useShop();
  const navigate = useNavigate();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-3xl border-t bg-background" data-testid="service-picker-sheet">
        <SheetHeader><SheetTitle className="text-lg">Cosa prenotiamo?</SheetTitle></SheetHeader>
        <ul className="overflow-y-auto px-4 pb-8">
          {shop.data?.services.map((s) => (
            <li key={s.id}>
              <button type="button" data-testid={`picker-service-${s.id}`}
                onClick={() => { onOpenChange(false); navigate(`/prenota/${s.id}`); }}
                className="flex w-full items-center gap-3 border-b py-4 text-left transition-colors hover:text-primary">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="flex-1"><span className="block font-medium">{s.name}</span>
                  <span className="text-sm text-muted-foreground">{durLabel(s.duration_min)}</span></span>
                <span className="font-medium tnum">{euro(s.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

export default function ClientLayout({ children, bare = false, title }: { children: React.ReactNode; bare?: boolean; title?: string }) {
  const [picker, setPicker] = useState(false);
  const me = useMe();
  return (
    <div className="min-h-dvh pb-32">
      {!bare && (
        <header className="sticky top-0 z-20 bg-background/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-5">
            <h1 className="text-xl font-semibold" data-testid="page-title">{title}</h1>
            {me.data && (
              <Link to="/messaggi" aria-label="Messaggi" data-testid="client-header-bell"
                className="relative ml-auto mr-2 grid size-10 place-items-center rounded-full hover:bg-surface-container">
                <Bell className="size-5" />
                {!!me.data.unread && <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground" data-testid="client-header-unread">{me.data.unread}</span>}
              </Link>
            )}
            {me.data?.role === "staff" && (
              <Link to="/staff" className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:border-primary" data-testid="client-to-staff-link">Agenda staff</Link>
            )}
          </div>
        </header>
      )}
      <main className={cn("mx-auto max-w-2xl", !bare && "px-5")}>{children}</main>

      <nav className="fixed inset-x-3 bottom-3 z-30 mx-auto max-w-xl pb-[env(safe-area-inset-bottom)]" data-testid="client-bottom-nav">
        <div className="relative grid grid-cols-5 rounded-3xl border bg-card/95 shadow-2xl backdrop-blur">
          {LEFT.map((t) => <Tab key={t.to} t={t} />)}
          <div className="relative">
            <button type="button" aria-label="Prenota" onClick={() => setPicker(true)} data-testid="nav-book-fab"
              className="absolute -top-7 left-1/2 grid size-16 -translate-x-1/2 place-items-center rounded-full border-[6px] border-background bg-primary text-primary-foreground shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95">
              <Plus className="size-7" strokeWidth={2.2} />
            </button>
          </div>
          {RIGHT.map((t) => <Tab key={t.to} t={t} />)}
        </div>
      </nav>
      <ServicePicker open={picker} onOpenChange={setPicker} />
    </div>
  );
}
