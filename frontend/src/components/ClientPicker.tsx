import { useState } from "react";
import { Search, UserCheck, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { fullName, useClients } from "@/lib/shop";
import type { ClientRow } from "@/lib/types";

/** Search a registered client by name, phone or email. */
export default function ClientPicker({ value, onChange, testid = "client-picker" }: {
  value: ClientRow | null; onChange: (c: ClientRow | null) => void; testid?: string;
}) {
  const clients = useClients();
  const [q, setQ] = useState("");
  if (value)
    return (
      <div className="flex items-center gap-2 rounded-lg border border-primary/50 bg-primary-container px-3 py-2.5" data-testid={`${testid}-selected`}>
        <UserCheck className="size-4 text-primary" />
        <span className="flex-1 text-sm font-medium">{fullName(value)} <span className="text-muted-foreground">· {value.phone}</span></span>
        <button type="button" aria-label="Rimuovi" onClick={() => onChange(null)} data-testid={`${testid}-clear`}><X className="size-4" /></button>
      </div>
    );
  const needle = q.trim().toLowerCase();
  const matches = needle
    ? (clients.data ?? []).filter((c) => `${c.first_name} ${c.last_name} ${c.phone} ${c.email}`.toLowerCase().includes(needle)).slice(0, 6)
    : [];
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-11 pl-9" placeholder="Cerca cliente registrato…" value={q} onChange={(e) => setQ(e.target.value)} data-testid={`${testid}-search`} />
      {matches.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-lg border bg-popover shadow-xl">
          {matches.map((c) => (
            <li key={c.user_id}>
              <button type="button" onClick={() => { onChange(c); setQ(""); }} data-testid={`${testid}-option-${c.user_id}`}
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-surface-container">
                <span className="font-medium">{fullName(c)}</span>
                <span className="text-xs text-muted-foreground tnum">{c.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {needle && matches.length === 0 && clients.data && <p className="mt-1 text-xs text-muted-foreground">Nessun cliente trovato.</p>}
    </div>
  );
}
