import { NavLink } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { CalendarDays, Eye, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";

const LINKS = [
  { to: "/staff", label: "Agenda", icon: CalendarDays, id: "agenda" },
  { to: "/staff/impostazioni", label: "Impostazioni", icon: Settings, id: "settings" },
];

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 sm:px-6">
          <Logo size="sm" className="hidden sm:flex" />
          <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-background">Staff</span>
          <nav className="ml-auto flex items-center gap-1 sm:ml-6 sm:mr-auto">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end data-testid={`staff-nav-${l.id}-link`}
                className={({ isActive }) =>
                  cn("flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
                    isActive ? "bg-primary-container text-on-primary-container" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <l.icon className="size-4" />
                <span className="hidden sm:inline">{l.label}</span>
              </NavLink>
            ))}
            <NavLink to="/?vista=cliente" data-testid="staff-to-client-link"
              className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <Eye className="size-4" />
              <span className="hidden sm:inline">Vista cliente</span>
            </NavLink>
          </nav>
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
