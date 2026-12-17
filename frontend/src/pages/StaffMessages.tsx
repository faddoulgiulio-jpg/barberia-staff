import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { it } from "date-fns/locale";
import { Loader2, Send, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import ClientPicker from "@/components/ClientPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { errMsg } from "@/lib/shop";
import type { ClientRow, Message, MessageIn } from "@/lib/types";

export default function StaffMessages() {
  const qc = useQueryClient();
  const sent = useQuery({ queryKey: ["staff-messages"], queryFn: () => apiGet<Message[]>("/staff/messages") });
  const [target, setTarget] = useState<"tutti" | "uno">("tutti");
  const [client, setClient] = useState<ClientRow | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: (m: MessageIn) => apiPost<Message>("/staff/messages", m),
    onSuccess: () => {
      toast.success("Messaggio inviato");
      setTitle(""); setBody(""); setClient(null);
      void qc.invalidateQueries({ queryKey: ["staff-messages"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/staff/messages/${id}`),
    onSuccess: () => { toast.success("Messaggio eliminato"); void qc.invalidateQueries({ queryKey: ["staff-messages"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const valid = title.trim() && body.trim() && (target === "tutti" || client);

  return (
    <StaffLayout title="Messaggi">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <section className="space-y-3 rounded-2xl bg-card p-5" data-testid="compose-message">
          <h2 className="font-semibold">Nuovo messaggio</h2>
          <Tabs value={target} onValueChange={(v) => setTarget(v as "tutti" | "uno")}>
            <TabsList className="w-full">
              <TabsTrigger value="tutti" data-testid="compose-target-all">Tutti i clienti</TabsTrigger>
              <TabsTrigger value="uno" data-testid="compose-target-one">Un cliente</TabsTrigger>
            </TabsList>
          </Tabs>
          {target === "uno" && <ClientPicker value={client} onChange={setClient} testid="compose-client-picker" />}
          <div className="space-y-1.5"><Label>Titolo</Label>
            <Input className="h-11" value={title} maxLength={80} placeholder="Es. Chiusura per ferie" onChange={(e) => setTitle(e.target.value)} data-testid="compose-title-input" /></div>
          <div className="space-y-1.5"><Label>Testo</Label>
            <Textarea rows={5} value={body} maxLength={1000} placeholder="Scrivi il messaggio…" onChange={(e) => setBody(e.target.value)} data-testid="compose-body-input" /></div>
          <Button className="w-full" size="lg" disabled={!valid || send.isPending} data-testid="compose-send-button"
            onClick={() => send.mutate({ to_user_id: target === "uno" ? client?.user_id ?? null : null, title, body })}>
            {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Invia
          </Button>
          <p className="text-xs text-muted-foreground">I clienti vedono i messaggi nell'app (campanella in alto nella home).</p>
        </section>
        <section>
          <h2 className="mb-3 font-semibold">Inviati</h2>
          {sent.isPending && <div className="h-24 animate-pulse rounded-2xl bg-muted" />}
          {sent.data?.length === 0 && <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="sent-empty">Nessun messaggio inviato.</p>}
          <ul className="space-y-3" data-testid="sent-list">
            {sent.data?.map((m) => (
              <li key={m.id} className="rounded-2xl bg-card p-4" data-testid={`sent-message-${m.id}`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{m.title}</p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" />{m.to_name} · {format(new Date(m.created_at), "d MMM HH:mm", { locale: it })}</p>
                    <p className="mt-2 text-sm whitespace-pre-line text-foreground/85">{m.body}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label="Elimina" className="text-destructive" data-testid={`sent-delete-${m.id}`}
                    onClick={() => { if (window.confirm("Eliminare il messaggio? I clienti non lo vedranno più.")) del.mutate(m.id); }}><Trash2 /></Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </StaffLayout>
  );
}
