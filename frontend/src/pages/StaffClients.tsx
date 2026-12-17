import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Loader2, Mail, MessageSquare, Minus, Phone, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiPatch, apiPost } from "@/lib/api";
import { errMsg, fullName, useClients, useShop } from "@/lib/shop";
import { cn } from "@/lib/utils";
import WhatsAppButton from "@/components/WhatsAppButton";
import type { BlockIn, ClientRow, Message, MessageIn, StampAdjustIn } from "@/lib/types";

export function SendMessageDialog({ to, open, onOpenChange }: { to: ClientRow | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: (m: MessageIn) => apiPost<Message>("/staff/messages", m),
    onSuccess: () => {
      toast.success("Messaggio inviato");
      setTitle(""); setBody("");
      void qc.invalidateQueries({ queryKey: ["staff-messages"] });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="send-message-dialog">
        <DialogHeader>
          <DialogTitle>Messaggio a {to ? fullName(to) : "tutti i clienti"}</DialogTitle>
          <DialogDescription>Il cliente lo vede nell'app, nella campanella in alto.</DialogDescription>
        </DialogHeader>
        <Input className="h-11" placeholder="Titolo" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} data-testid="message-title-input" />
        <Textarea rows={4} placeholder="Scrivi il messaggio…" value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} data-testid="message-body-input" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annulla</Button>
          <Button disabled={!title.trim() || !body.trim() || send.isPending} data-testid="message-send-button"
            onClick={() => send.mutate({ to_user_id: to?.user_id ?? null, title, body })}>
            {send.isPending && <Loader2 className="animate-spin" />} Invia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClientCard({ c, required, onMessage }: { c: ClientRow; required: number; onMessage: (c: ClientRow) => void }) {
  const qc = useQueryClient();
  const done = () => void qc.invalidateQueries({ queryKey: ["staff-clients"] });
  const stamps = useMutation({
    mutationFn: (b: StampAdjustIn) => apiPost<ClientRow>(`/staff/clients/${c.user_id}/stamps`, b),
    onSuccess: done, onError: (e) => toast.error(errMsg(e)),
  });
  const block = useMutation({
    mutationFn: (b: BlockIn) => apiPatch<ClientRow>(`/staff/clients/${c.user_id}/block`, b),
    onSuccess: (r) => { toast.success(r.blocked ? "Cliente bloccato" : "Cliente sbloccato"); done(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: () => apiDelete<void>(`/staff/clients/${c.user_id}`),
    onSuccess: () => { toast.success("Cliente eliminato"); done(); void qc.invalidateQueries({ queryKey: ["agenda"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const shown = Math.min(c.stamps, required);
  return (
    <li className={cn("rounded-2xl bg-card p-4", c.blocked && "ring-1 ring-destructive/60")} data-testid={`client-card-${c.user_id}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-container font-semibold">{(c.first_name || c.email).slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">{fullName(c)}
            {c.blocked && <span className="rounded-full bg-error-container px-2 py-0.5 text-[11px] text-on-error-container">Bloccato</span>}</p>
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {c.phone && <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:text-primary"><Phone className="size-3" />{c.phone}</a>}
            <span className="inline-flex items-center gap-1 break-all"><Mail className="size-3" />{c.email}</span>
          </p>
          <p className="text-xs text-muted-foreground tnum">{c.visits} visite</p>
        </div>
        <WhatsAppButton compact phone={c.phone} testid={`client-whatsapp-${c.user_id}`}
          text={`Ciao ${c.first_name}, ti scrivo da L'officina del barbiere. `} />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 gap-1" data-testid={`client-stamps-${c.user_id}`}>
          {Array.from({ length: required }).map((_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full", i < shown ? "bg-primary" : "bg-surface-container")} />
          ))}
        </div>
        <span className="w-12 text-right text-sm font-semibold tnum">{shown}/{required}</span>
        <Button variant="outline" size="icon-sm" aria-label="Togli bollino" disabled={stamps.isPending || c.stamps === 0}
          onClick={() => stamps.mutate({ delta: -1 })} data-testid={`client-stamp-minus-${c.user_id}`}><Minus /></Button>
        <Button variant="outline" size="icon-sm" aria-label="Aggiungi bollino" disabled={stamps.isPending}
          onClick={() => stamps.mutate({ delta: 1 })} data-testid={`client-stamp-plus-${c.user_id}`}><Plus /></Button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button variant="outline" size="sm" onClick={() => onMessage(c)} data-testid={`client-message-button-${c.user_id}`}><MessageSquare /> Messaggio</Button>
        <Button variant="outline" size="sm" disabled={block.isPending} data-testid={`client-block-button-${c.user_id}`}
          onClick={() => block.mutate({ blocked: !c.blocked })}>
          {c.blocked ? <><ShieldCheck /> Sblocca</> : <><Ban /> Blocca</>}
        </Button>
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" disabled={del.isPending} data-testid={`client-delete-button-${c.user_id}`}
          onClick={() => { if (window.confirm(`Eliminare ${fullName(c)}? Account, tessera e appuntamenti futuri verranno rimossi.`)) del.mutate(); }}>
          {del.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Elimina
        </Button>
      </div>
    </li>
  );
}

export default function StaffClients() {
  const clients = useClients();
  const shop = useShop();
  const [q, setQ] = useState("");
  const [msgTo, setMsgTo] = useState<ClientRow | null>(null);
  const [msgOpen, setMsgOpen] = useState(false);
  const needle = q.trim().toLowerCase();
  const list = (clients.data ?? []).filter((c) => !needle || `${c.first_name} ${c.last_name} ${c.phone} ${c.email}`.toLowerCase().includes(needle));
  return (
    <StaffLayout title="Clienti">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-11 pl-9" placeholder="Cerca per nome, telefono o email" value={q} onChange={(e) => setQ(e.target.value)} data-testid="clients-search-input" />
        </div>
        <p className="text-sm text-muted-foreground" data-testid="clients-count">{clients.data?.length ?? 0} clienti registrati</p>
      </div>
      {clients.isPending && <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-muted" />)}</div>}
      {clients.isError && <p className="text-sm text-muted-foreground">Clienti non disponibili.</p>}
      {clients.data && list.length === 0 && <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="clients-empty">Nessun cliente.</p>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((c) => <ClientCard key={c.user_id} c={c} required={shop.data?.stamps_required ?? 10} onMessage={(x) => { setMsgTo(x); setMsgOpen(true); }} />)}
      </ul>
      <SendMessageDialog to={msgTo} open={msgOpen} onOpenChange={setMsgOpen} />
    </StaffLayout>
  );
}
