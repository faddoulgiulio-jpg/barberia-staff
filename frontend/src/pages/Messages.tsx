import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { Bell } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import { apiGet, apiPost } from "@/lib/api";
import type { Message } from "@/lib/types";

export default function Messages() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["messages"], queryFn: () => apiGet<Message[]>("/messages") });
  const read = useMutation({
    mutationFn: () => apiPost<void>("/messages/read"),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["me"] }),
  });
  const { mutate } = read;
  // Opening the inbox marks everything as read (idempotent).
  useEffect(() => { if (q.isSuccess) mutate(); }, [q.isSuccess, mutate]);

  return (
    <ClientLayout title="Messaggi">
      {q.isPending && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />)}</div>}
      {q.isError && <p className="rounded-xl border p-4 text-sm text-muted-foreground">Messaggi non disponibili al momento.</p>}
      {q.data?.length === 0 && (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="messages-empty">
          <Bell className="mx-auto mb-2 size-6" /> Nessun messaggio dalla barberia.
        </div>
      )}
      <ul className="space-y-3" data-testid="messages-list">
        {q.data?.map((m) => (
          <li key={m.id} className="rounded-2xl bg-card p-4" data-testid={`message-item-${m.id}`}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{m.title}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{format(new Date(m.created_at), "d MMM HH:mm", { locale: it })}</span>
            </div>
            <p className="mt-1 text-sm whitespace-pre-line text-foreground/85">{m.body}</p>
          </li>
        ))}
      </ul>
    </ClientLayout>
  );
}
