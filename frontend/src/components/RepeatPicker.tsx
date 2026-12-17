import { Repeat } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { RepeatDays } from "@/lib/types";

const OPTIONS = ["0", "7", "14", "21", "28"];
const LABEL: Record<string, string> = { "0": "Non ripetere", "7": "Ogni 7 giorni", "14": "Ogni 14 giorni", "21": "Ogni 21 giorni", "28": "Ogni 28 giorni" };

/** "Ripeti" control at the bottom of the booking dialogs. */
export default function RepeatPicker({ every, count, onChange }: {
  every: RepeatDays | null; count: number; onChange: (every: RepeatDays | null, count: number) => void;
}) {
  return (
    <div className="rounded-xl border p-3" data-testid="repeat-picker">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-medium"><Repeat className="size-4 text-primary" /> Ripeti</p>
      <div className="grid grid-cols-2 gap-2">
        <Select value={String(every ?? 0)} onValueChange={(v: string) => onChange(v === "0" ? null : (Number(v) as RepeatDays), v === "0" ? 1 : Math.max(count, 4))}>
          <SelectTrigger className="h-11 w-full" data-testid="repeat-every-select"><SelectValue>{(v) => LABEL[v as string]}</SelectValue></SelectTrigger>
          <SelectContent>{OPTIONS.map((o) => <SelectItem key={o} value={o} data-testid={`repeat-every-option-${o}`}>{LABEL[o]}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(count)} disabled={!every} onValueChange={(v: string) => onChange(every, Number(v))}>
          <SelectTrigger className="h-11 w-full" data-testid="repeat-count-select"><SelectValue>{(v) => (every ? `${v} volte` : "—")}</SelectValue></SelectTrigger>
          <SelectContent>{Array.from({ length: 11 }, (_, i) => String(i + 2)).map((n) => <SelectItem key={n} value={n}>{n} volte</SelectItem>)}</SelectContent>
        </Select>
      </div>
    </div>
  );
}
