import { Scissors } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import { euro, useMe, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";

export default function Loyalty() {
  const me = useMe();
  const shop = useShop();
  const required = shop.data?.stamps_required ?? 10;
  const stamps = Math.min(me.data?.stamps ?? 0, required);
  const ready = !!me.data?.reward_ready;
  const eligible = shop.data?.services.filter((s) => s.loyalty_eligible).map((s) => s.name).join(", ") || "Taglio";

  return (
    <ClientLayout title="Tessera fedeltà">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary/80 to-primary/45 p-6 text-primary-foreground shadow-2xl" data-testid="loyalty-card">
        <div className="absolute -top-10 -right-10 size-40 rounded-full border border-black/10" />
        <div className="absolute -right-4 -bottom-16 size-48 rounded-full border border-black/10" />
        <p className="text-xs font-semibold uppercase tracking-[0.3em] opacity-70">L'officina del barbiere</p>
        <p className="mt-1 text-2xl font-semibold">Tessera fedeltà</p>
        <p className="text-sm opacity-80">{me.data ? `${me.data.first_name} ${me.data.last_name}` : ""}</p>
        <div className="mt-6 grid grid-cols-5 gap-3" data-testid="loyalty-stamps">
          {Array.from({ length: required }).map((_, i) => (
            <div key={i} data-testid={`loyalty-stamp-${i + 1}`} data-filled={i < stamps}
              className={cn("grid aspect-square place-items-center rounded-full border-2 transition-colors",
                i < stamps ? "border-background bg-background text-primary" : "border-current/30 border-dashed")}>
              {i < stamps ? <Scissors className="size-5" /> : <span className="text-sm font-medium opacity-40 tnum">{i + 1}</span>}
            </div>
          ))}
        </div>
        <p className="mt-5 text-lg font-semibold tnum" data-testid="loyalty-count">{stamps} / {required} bollini</p>
      </section>

      <div className="mt-6 rounded-2xl bg-card p-5 text-sm" data-testid="loyalty-info">
        {ready ? (
          <p className="text-base font-medium text-primary" data-testid="loyalty-reward-ready">
            Complimenti! Il tuo prossimo {eligible.toLowerCase()} costa solo {euro(shop.data?.reward_price ?? 10)}, applicato in automatico quando prenoti.
          </p>
        ) : (
          <p className="text-base">Ti mancano <span className="font-semibold text-primary">{required - stamps}</span> bollini al premio.</p>
        )}
        <ul className="mt-4 space-y-2 text-muted-foreground">
          <li>• A fine servizio il barbiere conferma il bollino sulla tua tessera.</li>
          <li>• Con {required} bollini il prossimo {eligible.toLowerCase()} costa {euro(shop.data?.reward_price ?? 10)}.</li>
          <li>• Usato il premio, la tessera riparte da zero.</li>
        </ul>
      </div>
    </ClientLayout>
  );
}
