import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { Bell, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import ClientLayout from "@/components/ClientLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api";
import { errMsg } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { ClientMessageIn, Message } from "@/lib/types";

/** Chat between the client and the shop (shop broadcasts included). */
export default function Messages() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["messages"], queryFn: () => apiGet<Message[]>("/messages"), refetchInterval: 30000 });
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const read = useMutation({
    mutationFn: () => apiPost<void>("/messages/read"),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["me"] }),
  });
  const send = useMutation({
    mutationFn: (m: ClientMessageIn) => apiPost<Message>("/messages", m),
    onSuccess: () => { setText(""); void qc.invalidateQueries({ queryKey: ["messages"] }); },
    onError: (e) => toast.error(errMsg(e, "Messaggio non inviato")),
  });
  const { mutate } = read;
  const count = q.data?.length ?? 0;
  // Opening the chat marks everything as read (idempotent) and scrolls to the latest message.
  useEffect(() => {
    if (!q.isSuccess) return;
    mutate();
    end.current?.scrollIntoView({ block: "end" });
  }, [q.isSuccess, count, mutate]);
  const items = [...(q.data ?? [])].reverse();

  return (
    <ClientLayout title="Messaggi">
      {q.isPending && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />)}</div>}
      {q.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Messaggi non disponibili al momento.</p>}
      {q.data?.length === 0 && (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="messages-empty">
          <Bell className="mx-auto mb-2 size-6" /> Nessun messaggio. Scrivi qui sotto alla barberia.
        </div>
      )}
      <ul className="space-y-3 pb-48" data-testid="messages-list">
        {items.map((m) => {
          const mine = m.from_role === "cliente";
          return (
            <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")} data-testid={`message-item-${m.id}`}>
              <div className={cn("max-w-[85%] rounded-2xl p-3.5 animate-rise", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-card")}>
                {!mine && <p className="text-xs font-semibold text-primary">{m.to_user_id ? "L'officina del barbiere" : "L'officina del barbiere · a tutti"}</p>}
                {m.title && <p className="mt-0.5 font-semibold">{m.title}</p>}
                <p className={cn("mt-0.5 text-sm whitespace-pre-line", !mine && "text-foreground/85")}>{m.body}</p>
                <p className={cn("mt-1 text-right text-[11px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                  {format(new Date(m.created_at), "d MMM HH:mm", { locale: it })}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div ref={end} />
      <div className="fixed inset-x-0 bottom-[calc(112px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl px-4">
        <div className="flex items-end gap-2 rounded-2xl border bg-background/95 p-2 shadow-xl backdrop-blur" data-testid="chat-composer">
          <Textarea rows={1} value={text} maxLength={1000} placeholder="Scrivi alla barberia…" className="max-h-32 min-h-10 resize-none border-0 bg-transparent"
            onChange={(e) => setText(e.target.value)} data-testid="chat-input" />
          <Button size="icon" className="size-10 shrink-0 rounded-full" aria-label="Invia" disabled={!text.trim() || send.isPending}
            onClick={() => send.mutate({ body: text })} data-testid="chat-send-button">
            {send.isPending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </div>
      </div>
    </ClientLayout>
  );
}
