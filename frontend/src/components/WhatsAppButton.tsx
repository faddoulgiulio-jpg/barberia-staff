import { cn } from "@/lib/utils";
import { waLink } from "@/lib/whatsapp";

function WaIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.4 5.1 5.24-1.37A9.93 9.93 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.17-1.14l-.3-.18-3.1.81.83-3.03-.2-.31a8.2 8.2 0 1 1 6.94 3.85Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.13-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.72-1.33.08-.16.04-.3-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.48c-.16 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74 1.57.68 2.19.74 2.98.62.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.17-.06-.11-.22-.17-.47-.29Z" />
    </svg>
  );
}

/** Opens WhatsApp straight to the client's number with a ready-made text. Hidden when there's no usable number. */
export default function WhatsAppButton({ phone, text, label = "WhatsApp", compact = false, className, testid }:
  { phone: string | null | undefined; text?: string; label?: string; compact?: boolean; className?: string; testid: string }) {
  const href = waLink(phone, text);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-testid={testid} aria-label={`Scrivi su WhatsApp a ${phone}`}
      className={cn("inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] font-medium text-[#0b1f13] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.98]",
        compact ? "size-8 rounded-full" : "h-10 px-4 text-sm", className)}>
      <WaIcon className={compact ? "size-4" : "size-4.5"} />{!compact && label}
    </a>
  );
}
