/** wa.me link for a client's phone (Italian numbers without prefix get +39). Returns null if the number is unusable. */
export function waLink(phone: string | null | undefined, text = ""): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (/^3\d{8,9}$/.test(d) || /^0\d{6,10}$/.test(d)) d = `39${d}`;
  d = d.replace(/\D/g, "");
  if (d.length < 8) return null;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
