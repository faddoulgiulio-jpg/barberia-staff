import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import PushCard from "@/components/PushCard";
import { apiGet, apiPost } from "@/lib/api";
import type { StaffNotices } from "@/lib/types";
import { UserButton } from "@clerk/react";
import { Bell, CalendarDays, CalendarPlus, CalendarX2, Eye, MessageSquare, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMe } from "@/lib/shop";
import Logo from "@/components/Logo";

const LINKS = [
  { to: "/staff", label: "Agenda", icon: CalendarDays, id: "agenda" },
  { to: "/staff/clienti", label: "Clienti", icon: Users, id: "clients" },
  { to: "/staff/messaggi", label: "Messaggi", icon: MessageSquare, id: "messages" },
  { to: "/staff/impostazioni", label: "Impostazioni", icon: Settings, id: "settings" },
];

function NoticesBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["staff-notices"], queryFn: () => apiGet<StaffNotices>("/staff/notifications"), refetchInterval: 30000 });
  const read = useMutation({ mutationFn: () => apiPost<void>("/staff/notifications/read"), onSuccess: () => void qc.invalidateQueries({ queryKey: ["staff-notices"] }) });
  const unread = q.data?.unread ?? 0;
  return (
    <>
      <button type="button" aria-label="Avvisi" data-testid="staff-notices-button"
        onClick={() => { setOpen(true); if (unread) read.mutate(); void qc.invalidateQueries({ queryKey: ["agenda"] }); }}
        className="relative grid size-10 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-container hover:text-foreground">
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground" data-testid="staff-notices-badge">{unread}</span>}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full bg-background sm:max-w-md" data-testid="staff-notices-sheet">
          <SheetHeader><SheetTitle>Avvisi</SheetTitle></SheetHeader>
          <div className="space-y-3 overflow-y-auto px-4 pb-6">
            <PushCard text="Ricevi un avviso sul telefono quando un cliente prenota o disdice." />
            <Link to="/staff/impostazioni?tab=avvisi" onClick={() => setOpen(false)} data-testid="staff-notices-settings-link"
              className="flex items-center justify-between rounded-xl bg-surface-container px-3 py-2.5 text-sm font-medium transition-colors hover:bg-primary hover:text-primary-foreground">
              Gestisci notifiche e promemoria <span aria-hidden>›</span>
            </Link>
            {q.data?.items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground" data-testid="staff-notices-empty">Nessun avviso.</p>}
            {q.data?.items.map((n) => (
              <div key={n.id} className="flex gap-3 rounded-xl bg-card p-3 text-sm" data-testid={`staff-notice-${n.id}`}>
                {n.kind === "prenotazione" ? <CalendarPlus className="size-5 shrink-0 text-primary" />
                  : n.kind === "messaggio" ? <MessageSquare className="size-5 shrink-0 text-primary" />
                    : <CalendarX2 className="size-5 shrink-0 text-destructive" />}
                <div><p>{n.text}</p><p className="mt-1 text-xs text-muted-foreground">{format(new Date(n.created_at), "d MMM HH:mm", { locale: it })}</p></div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export default function StaffLayout({ children, title }: { children: React.ReactNode; title: string }) {
  const unread = useMe().data?.unread ?? 0;
  return (
    <div className="min-h-dvh bg-black/40">
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-3 sm:px-6">
          <h1 className="text-xl font-bold tracking-wide uppercase sm:text-2xl" data-testid="staff-page-title">{title}</h1>
          <nav className="ml-auto flex items-center gap-0.5">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} end data-testid={`staff-nav-${l.id}-link`} aria-label={l.label}
                className={({ isActive }) => cn("flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors sm:px-3",
                  isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-surface-container hover:text-foreground")}>
                <span className="relative">
                  <l.icon className="size-[18px]" />
                  {l.id === "messages" && unread > 0 && (
                    <span className="absolute -top-2 -right-2.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white" data-testid="staff-messages-unread">{unread}</span>
                  )}
                </span>
                <span className="hidden md:inline">{l.label}</span>
              </NavLink>
            ))}
            <NavLink to="/" data-testid="staff-to-client-link" aria-label="Vista cliente"
              className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-container hover:text-foreground">
              <Eye className="size-[18px]" /><span className="text-xs sm:text-sm">App cliente</span>
            </NavLink>
          </nav>
          <NoticesBell />
          <Logo size="sm" className="hidden xl:flex" />
          <UserButton />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
