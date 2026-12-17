import { Scissors } from "lucide-react";
import { cn } from "@/lib/utils";
import { useShop } from "@/lib/shop";

// Shows the uploaded logo (Impostazioni → Foto e logo); falls back to a wordmark.
export default function Logo({ size = "lg", className }: { size?: "sm" | "lg"; className?: string }) {
  const shop = useShop();
  const logo = shop.data?.logo_url;
  if (size === "sm")
    return (
      <div data-testid="logo-small" className={cn("flex items-center gap-2", className)}>
        {logo ? (
          <img src={logo} alt="L'officina del barbiere" className="size-9 rounded-lg bg-white object-contain p-0.5" />
        ) : (
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground"><Scissors className="size-4" /></span>
        )}
        <span className="leading-tight">
          <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">L'officina</span>
          <span className="block text-sm font-semibold">del barbiere</span>
        </span>
      </div>
    );
  return (
    <div data-testid="logo-large" className={cn("flex flex-col items-center text-center", className)}>
      {logo ? (
        <img src={logo} alt="L'officina del barbiere" className="size-36 rounded-3xl bg-white object-contain p-2 shadow-2xl sm:size-40" data-testid="logo-image" />
      ) : (
        <>
          <div className="grid size-28 place-items-center rounded-full border-2 border-primary bg-black/40 backdrop-blur">
            <Scissors className="size-10 text-primary" strokeWidth={1.5} />
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.35em] text-primary">L'officina</p>
          <p className="text-2xl font-semibold tracking-tight">del barbiere</p>
        </>
      )}
    </div>
  );
}
