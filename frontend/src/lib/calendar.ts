import type { Appointment } from "./types";

const SHOP = "L'officina del barbiere";
const compact = (date: string, hhmm: string) => `${date.replace(/-/g, "")}T${hhmm.replace(":", "")}00`;
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

// Europe/Rome definition so Apple/Google place the event at the shop's local time.
const VTZ = [
  "BEGIN:VTIMEZONE", "TZID:Europe/Rome",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

/** .ics file: opens the Calendar app on iPhone, and calendar apps on Android/desktop. */
export function downloadIcs(a: Appointment, location = "") {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Officina del barbiere//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...VTZ,
    "BEGIN:VEVENT",
    `UID:${a.id}@officinadelbarbiere`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;TZID=Europe/Rome:${compact(a.date, a.start)}`,
    `DTEND;TZID=Europe/Rome:${compact(a.date, a.end)}`,
    `SUMMARY:${esc(`${a.service_name} - ${SHOP}`)}`,
    `DESCRIPTION:${esc(`Con ${a.barber_name}`)}`,
    ...(location ? [`LOCATION:${esc(location)}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", `DESCRIPTION:${esc(a.service_name)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `appuntamento-${a.date}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Google Calendar "add event" page (Android and any browser). */
export function googleCalendarUrl(a: Appointment, location = "") {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: `${a.service_name} - ${SHOP}`,
    dates: `${compact(a.date, a.start)}/${compact(a.date, a.end)}`,
    ctz: "Europe/Rome",
    details: `Con ${a.barber_name}`,
    location,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
