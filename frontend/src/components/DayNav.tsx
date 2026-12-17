import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { it } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { navDate, shiftIso, toDate, toIso } from "@/lib/shop";

interface Props {
  date: string;
  onChange: (d: string) => void;
  minDate?: string; // ISO; days before are disabled
  today: string;
}

export default function DayNav({ date, onChange, minDate, today }: Props) {
  const [open, setOpen] = useState(false);
  const prevDisabled = minDate !== undefined && date <= minDate;
  const label = date === today ? "Oggi" : date === shiftIso(today, 1) ? "Domani" : date === shiftIso(today, -1) ? "Ieri" : null;
  return (
    <div className="flex items-center gap-2" data-testid="day-nav">
      <Button
        variant="outline"
        size="icon-lg"
        aria-label="Giorno precedente"
        data-testid="day-prev-button"
        disabled={prevDisabled}
        onClick={() => onChange(shiftIso(date, -1))}
      >
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          data-testid="day-picker-trigger"
          className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-semibold capitalize transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CalendarDays className="size-4 shrink-0 text-primary" />
          <span className="truncate" data-testid="day-current-label">
            {label && <span className="mr-1 text-primary">{label} ·</span>}
            {navDate(date)}
            <span className="hidden sm:inline"> {date.slice(0, 4)}</span>
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="center">
          <Calendar
            mode="single"
            locale={it}
            weekStartsOn={1}
            selected={toDate(date)}
            defaultMonth={toDate(date)}
            disabled={minDate ? { before: toDate(minDate) } : undefined}
            onSelect={(d: Date | undefined) => {
              if (d) {
                onChange(toIso(d));
                setOpen(false);
              }
            }}
          />
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon-lg"
        aria-label="Giorno successivo"
        data-testid="day-next-button"
        onClick={() => onChange(shiftIso(date, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
