import { addDays, format, parse } from "date-fns";
import { it } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { apiGet, ApiError } from "./api";
import type { ClientRow, Me, PublicInfo } from "./types";

// "today" always comes from the server (/api/shop); this only shifts/format ISO dates.
export const toDate = (iso: string) => parse(iso, "yyyy-MM-dd", new Date());
export const toIso = (d: Date) => format(d, "yyyy-MM-dd");
export const shiftIso = (iso: string, n: number) => toIso(addDays(toDate(iso), n));
const safe = (iso: string, pattern: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? format(toDate(iso), pattern, { locale: it }) : "";
export const longDate = (iso: string) => safe(iso, "EEEE d MMMM yyyy");
export const monthLabel = (iso: string) => safe(iso, "MMMM yyyy");
export const shortDate = (iso: string) => safe(iso, "EEE d MMM");
export const dayNum = (iso: string) => safe(iso, "d");
export const dayName = (iso: string) => safe(iso, "EEE");
export const euro = (n: number) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);
export const weekdayOf = (iso: string) => (toDate(iso).getDay() + 6) % 7; // 0 = lunedì
export const WEEKDAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
export const SERVICE_COLORS = ["#1d7fc4", "#0e95a8", "#9ea82c", "#c0392b", "#7b5ea7", "#d4762c", "#2e8b57", "#6b7280"];

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fmtMin = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const durLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m} min`);

export function errMsg(e: unknown, fallback = "Qualcosa è andato storto") {
  if (e instanceof ApiError) {
    const d = (e.body as { detail?: unknown } | null)?.detail;
    if (typeof d === "string") return d;
  }
  return fallback;
}

export const fullName = (u: { first_name: string; last_name: string; email?: string }) =>
  `${u.first_name} ${u.last_name}`.trim() || u.email || "—";

export const useShop = () => useQuery({ queryKey: ["shop"], queryFn: () => apiGet<PublicInfo>("/shop") });
/** Signed-in profile; disabled (data undefined) for guests. */
export function useMe() {
  const { isSignedIn } = useAuth();
  return useQuery({ queryKey: ["me"], queryFn: () => apiGet<Me>("/me"), enabled: !!isSignedIn });
}
export const useClients = () =>
  useQuery({ queryKey: ["staff-clients"], queryFn: () => apiGet<ClientRow[]>("/staff/clients") });
