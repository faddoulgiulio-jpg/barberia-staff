import { NavLink } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { CalendarDays, Eye, MessageSquare, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/components/Logo";

const LINKS = [
  { to: "/staff", label: "Agenda", icon: CalendarDays, id: "agenda" },
  { to: "/staff/clienti", label: "Clienti", icon: Users, id: "clients" },
  { to: "/staff/messaggi", label: "Messaggi", icon: MessageSquare, id: "messages" },
  { to: "/staff/impostazioni", label: "Impostazioni", icon: Settings, id: "settings" },
];

export default function StaffLayout({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="min-h-dvh bg-black/40">
      <header className="sticky top-0 z-20 border-b bg-[#111]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-3 sm:px-6">
          <h1 className="text-xl font-bold tracking-wide uppercase sm:text-2xl" data-testid="staff-page-title">{title}</h1>
          <nav className="ml-auto flex items-center gap-0.5">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end data-testid={`staff-nav-${l.id}-link`} aria-label={l.label}
                className={({ isActive }) => cn("flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors sm:px-3",
                  isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-surface-container hover:text-foreground")}>
                <l.icon className="size-[18px]" />
                <span className="hidden md:inline">{l.label}</span>
              </NavLink>
            ))}
            <NavLink to="/?vista=cliente" data-testid="staff-to-client-link" aria-label="Vista cliente"
              className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-container hover:text-foreground">
              <Eye className="size-[18px]" /><span className="hidden lg:inline">Vista cliente</span>
            </NavLink>
          </nav>
          <Logo size="sm" className="hidden xl:flex" />
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
