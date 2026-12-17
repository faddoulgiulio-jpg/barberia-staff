import { Link } from "react-router-dom";
import { Bell, BellRing, ChevronRight, Settings2, Trash2, Clock, Instagram, LayoutGrid, LogIn, MapPin, MessageCircle, Phone, UserRound } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import PushToggle from "@/components/PushToggle";
import { useMe, useShop, WEEKDAYS } from "@/lib/shop";

function RowLink({ to, href, icon: Icon, label, testid }: { to?: string; href?: string; icon: typeof Clock; label: string; testid: string }) {
  const cls = "flex items-center gap-3 border-b px-4 py-4 last:border-0 transition-colors hover:text-primary";
  const inner = (<><Icon className="size-5 text-primary" strokeWidth={1.6} /><span className="flex-1">{label}</span><ChevronRight className="size-4 text-muted-foreground" /></>);
  return href ? <a href={href} target="_blank" rel="noreferrer" className={cls} data-testid={testid}>{inner}</a>
    : <Link to={to ?? "/"} className={cls} data-testid={testid}>{inner}</Link>;
}

export default function InfoPage() {
  const shop = useShop();
  const me = useMe();
  const c = shop.data?.contacts;
  const wa = c?.whatsapp.replace(/[^0-9]/g, "");
  const ig = c?.instagram.replace(/^@/, "");
  return (
    <ClientLayout title="Info">
      <div className="space-y-5">
        {me.data && <h2 className="-mb-2 pt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground" data-testid="info-settings-heading">Impostazioni</h2>}
        <section className="overflow-hidden rounded-2xl bg-card" data-testid="info-account">
          {me.data ? (
            <>
              <RowLink to="/avvisami" icon={BellRing} label="Avvisi · posti liberi" testid="info-alerts-link" />
              <RowLink to="/profilo" icon={UserRound} label="Il mio profilo" testid="info-profile-link" />
              <RowLink to="/messaggi" icon={Bell} label={`Messaggi${me.data.unread ? ` (${me.data.unread} nuovi)` : ""}`} testid="info-messages-link" />
              {me.data.role !== "staff" && <RowLink to="/profilo?elimina=1" icon={Trash2} label="Elimina account" testid="info-delete-account-link" />}
              {me.data.role === "staff" && <RowLink to="/staff" icon={LayoutGrid} label="Area staff" testid="info-staff-link" />}
              {me.data.role === "staff" && <RowLink to="/staff/impostazioni?tab=avvisi" icon={Settings2} label="Gestione notifiche (staff)" testid="info-staff-notifications-link" />}
            </>
          ) : (
            <RowLink to="/sign-in" icon={LogIn} label="Accedi o registrati" testid="info-signin-link" />
          )}
        </section>

        {me.data && <PushToggle />}
        {shop.data && (
          <section className="rounded-2xl bg-card p-4 text-sm" data-testid="info-hours">
            <p className="mb-3 flex items-center gap-2 font-semibold"><Clock className="size-4 text-primary" /> Orari di apertura</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
              {shop.data.hours.days.map((d) => (
                <div key={d.weekday} className="contents">
                  <dt className="text-muted-foreground">{WEEKDAYS[d.weekday]}</dt>
                  <dd className="text-right tnum">{d.ranges.length ? d.ranges.map((r) => `${r.start}–${r.end}`).join("  ·  ") : "Chiuso"}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {c && (c.address || c.phone || c.whatsapp || c.instagram) && (
          <section className="overflow-hidden rounded-2xl bg-card" data-testid="info-contacts">
            {c.address && <RowLink href={`https://maps.google.com/?q=${encodeURIComponent(c.address)}`} icon={MapPin} label={c.address} testid="info-address-link" />}
            {c.phone && <RowLink href={`tel:${c.phone.replace(/\s/g, "")}`} icon={Phone} label={c.phone} testid="info-phone-link" />}
            {wa && <RowLink href={`https://wa.me/${wa.startsWith("39") ? wa : `39${wa}`}`} icon={MessageCircle} label="Scrivici su WhatsApp" testid="info-whatsapp-link" />}
            {ig && <RowLink href={`https://instagram.com/${ig}`} icon={Instagram} label={`@${ig}`} testid="info-instagram-link" />}
          </section>
        )}
      </div>
    </ClientLayout>
  );
}
