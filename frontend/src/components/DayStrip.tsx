import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { it } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dayName, dayNum, monthLabel, shiftIso, toDate, toIso } from "@/lib/shop";
import { cn } from "@/lib/utils";

interface Props {
  date: string;
  today: string;
  onChange: (d: string) => void;
  minDate?: string; // ISO; days before are disabled
  closedWeekdays?: number[]; // 0 = lunedì, shown dimmed
}

// Header (calendar + "OGGI"/month) and a 5-day strip with prev/next arrows.
export default function DayStrip({ date, today, onChange, minDate, closedWeekdays = [] }: Props) {
  const [open, setOpen] = useState(false);
  let start = shiftIso(date, -2);
  if (minDate && start < minDate) start = minDate;
  const days = Array.from({ length: 5 }, (_, i) => shiftIso(start, i));
  const prevDisabled = minDate !== undefined && date <= minDate;
  const wd = (iso: string) => (toDate(iso).getDay() + 6) % 7;

  return (
    <div data-testid="day-strip" className="rounded-2xl bg-card p-3">
      <div className="mb-2 flex items-center gap-3 px-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger data-testid="day-picker-trigger" aria-label="Scegli una data"
            className="grid size-10 place-items-center rounded-xl bg-surface-container text-foreground transition-colors hover:bg-primary hover:text-primary-foreground">
            <CalendarDays className="size-5" />
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" locale={it} weekStartsOn={1} selected={toDate(date)} defaultMonth={toDate(date)}
              disabled={minDate ? { before: toDate(minDate) } : undefined}
              onSelect={(d: Date | undefined) => { if (d) { onChange(toIso(d)); setOpen(false); } }} />
          </PopoverContent>
        </Popover>
        <button type="button" onClick={() => onChange(today)} data-testid="day-today-button"
          className="text-sm font-semibold uppercase tracking-wider transition-colors hover:text-primary">
          {date === today ? "Oggi" : "Torna a oggi"}
        </button>
        <span className="ml-auto text-sm capitalize text-muted-foreground" data-testid="day-month-label">{monthLabel(date)}</span>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Giorno precedente" data-testid="day-prev-button" disabled={prevDisabled}
          onClick={() => onChange(shiftIso(date, -1))}
          className="grid size-10 shrink-0 place-items-center rounded-xl transition-colors hover:bg-surface-container disabled:opacity-30">
          <ChevronLeft className="size-5" />
        </button>
        <div className="grid flex-1 grid-cols-5 gap-1">
          {days.map((d) => {
            const active = d === date;
            const closed = closedWeekdays.includes(wd(d));
            return (
              <button key={d} type="button" onClick={() => onChange(d)} data-testid={`day-option-${d}`} aria-pressed={active}
                className={cn("flex h-14 flex-col items-center justify-center rounded-xl transition-[background-color,color] duration-150",
                  active ? "bg-primary text-primary-foreground" : "hover:bg-surface-container",
                  closed && !active && "text-muted-foreground/60")}>
                <span className="text-lg font-semibold leading-none tnum">{dayNum(d)}</span>
                <span className="mt-1 text-[11px] lowercase">{d === today ? "oggi" : dayName(d)}</span>
              </button>
            );
          })}
        </div>
        <button type="button" aria-label="Giorno successivo" data-testid="day-next-button" onClick={() => onChange(shiftIso(date, 1))}
          className="grid size-10 shrink-0 place-items-center rounded-xl transition-colors hover:bg-surface-container">
          <ChevronRight className="size-5" />
        </button>
      </div>
    </div>
  );
}
