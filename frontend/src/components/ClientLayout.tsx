import { NavLink } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { CalendarCheck, LayoutGrid, Scissors, User } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";
import { useMe } from "@/lib/shop";

const TABS = [
  { to: "/", label: "Servizi", icon: Scissors, id: "services" },
  { to: "/appuntamenti", label: "Appuntamenti", icon: CalendarCheck, id: "bookings" },
  { to: "/profilo", label: "Profilo", icon: User, id: "profile" },
];

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const isStaff = me.data?.role === "staff";
  return (
    <div className="min-h-dvh pb-24">
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Logo size="sm" />
          <div className="flex items-center gap-2">
            {isStaff && (
              <NavLink to="/staff" data-testid="client-to-staff-link"
                className="flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors hover:bg-muted">
                <LayoutGrid className="size-3.5" /> Agenda staff
              </NavLink>
            )}
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" data-testid="client-bottom-nav">
        <div className="mx-auto grid max-w-2xl grid-cols-3">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end data-testid={`nav-${t.id}-tab`}
              className={({ isActive }) =>
                cn("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
              {({ isActive }) => (
                <>
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", isActive && "bg-primary-container")}>
                    <t.icon className="size-[18px]" />
                  </span>
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
