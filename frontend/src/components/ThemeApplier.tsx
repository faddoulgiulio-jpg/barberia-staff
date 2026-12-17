import { useLayoutEffect } from "react";
import { useShop } from "@/lib/shop";
import type { Theme } from "@/lib/types";

const DEFAULT: Theme = { background: "#161616", accent: "#8a9a5b" };

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Applies the colours chosen in Impostazioni → Colori to the CSS tokens. */
export function applyTheme(t: Theme) {
  const r = document.documentElement.style;
  const mix = (pct: number, other = "white") => `color-mix(in srgb, ${t.background} ${100 - pct}%, ${other} ${pct}%)`;
  r.setProperty("--background", t.background);
  r.setProperty("--card", mix(7));
  r.setProperty("--popover", mix(9));
  r.setProperty("--surface-container", mix(11));
  r.setProperty("--secondary", mix(11));
  r.setProperty("--muted", mix(11));
  r.setProperty("--accent", mix(13));
  r.setProperty("--sidebar", mix(7));
  for (const k of ["--primary", "--ring", "--sidebar-primary", "--sidebar-ring", "--chart-1"]) r.setProperty(k, t.accent);
  const fg = luminance(t.accent) > 0.35 ? "#121212" : "#ffffff";
  r.setProperty("--primary-foreground", fg);
  r.setProperty("--sidebar-primary-foreground", fg);
  r.setProperty("--primary-container", `color-mix(in srgb, ${t.accent} 18%, transparent)`);
  r.setProperty("--on-primary-container", `color-mix(in srgb, ${t.accent} 65%, white)`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.background);
}

export default function ThemeApplier() {
  const shop = useShop();
  const theme = shop.data?.theme ?? DEFAULT;
  useLayoutEffect(() => applyTheme(theme), [theme]);
  return null;
}
