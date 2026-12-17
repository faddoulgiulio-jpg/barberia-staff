import { Scissors } from "lucide-react";
import { cn } from "@/lib/utils";

// Placeholder wordmark until the official logo is uploaded (swap for an <img src="/logo.png" />).
export default function Logo({ size = "lg", className }: { size?: "sm" | "lg"; className?: string }) {
  if (size === "sm")
    return (
      <div data-testid="logo-small" className={cn("flex items-center gap-2", className)}>
        <span className="grid size-9 place-items-center rounded-full bg-foreground text-background">
          <Scissors className="size-4" />
        </span>
        <span className="leading-tight">
          <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">L'officina</span>
          <span className="block text-sm font-bold">del barbiere</span>
        </span>
      </div>
    );
  return (
    <div data-testid="logo-large" className={cn("flex flex-col items-center text-center", className)}>
      <div className="relative grid size-32 place-items-center rounded-full border-[3px] border-foreground bg-card shadow-[0_0_0_6px_var(--background),0_0_0_7px_var(--border)] sm:size-36">
        <div className="absolute inset-2 rounded-full border border-dashed border-primary/60" />
        <div className="flex flex-col items-center">
          <Scissors className="size-8 text-primary" strokeWidth={1.75} />
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">Dal taglio</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">alla barba</span>
        </div>
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-[0.35em] text-primary">L'officina</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">del barbiere</h1>
    </div>
  );
}
