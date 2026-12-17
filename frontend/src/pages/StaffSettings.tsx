import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import { errMsg, euro, useShop, WEEKDAYS } from "@/lib/shop";
import type { Barber, BarberUpdate, Hours, Service, ServiceIn, UserRow, UsersList } from "@/lib/types";

const ROLE_LABEL: Record<string, string> = { staff: "Staff", cliente: "Cliente" };

function ServiceRow({ s }: { s: Service | null; }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(s === null);
  const [form, setForm] = useState<ServiceIn>({ name: s?.name ?? "", duration_min: s?.duration_min ?? 30, price: s?.price ?? 20 });
  const done = () => void qc.invalidateQueries({ queryKey: ["shop"] });
  const save = useMutation({
    mutationFn: (body: ServiceIn) => (s ? apiPut<Service>(`/staff/services/${s.id}`, body) : apiPost<Service>("/staff/services", body)),
    onSuccess: () => {
      toast.success("Servizio salvato");
      done();
      if (s) setEditing(false);
      else setForm({ name: "", duration_min: 30, price: 20 });
    },
    onError: (e) => toast.error(errMsg(e, "Controlla i dati")),
  });
  const del = useMutation({
    mutationFn: () => apiDelete<void>(`/staff/services/${s?.id}`),
    onSuccess: () => { toast.success("Servizio eliminato"); done(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const tid = s?.id ?? "new";
  if (!editing && s)
    return (
      <TableRow data-testid={`service-row-${tid}`}>
        <TableCell className="font-medium whitespace-normal">{s.name}</TableCell>
        <TableCell className="text-right tnum">{s.duration_min} min</TableCell>
        <TableCell className="text-right tnum">{euro(s.price)}</TableCell>
        <TableCell className="text-right">
          <Button variant="ghost" size="icon-sm" aria-label="Modifica" onClick={() => setEditing(true)} data-testid={`service-edit-button-${tid}`}><Pencil /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Elimina" className="text-destructive" disabled={del.isPending} data-testid={`service-delete-button-${tid}`}
            onClick={() => { if (window.confirm(`Eliminare "${s.name}"?`)) del.mutate(); }}><Trash2 /></Button>
        </TableCell>
      </TableRow>
    );
  return (
    <TableRow data-testid={`service-row-${tid}`}>
      <TableCell><Input value={form.name} placeholder="Nome servizio" className="h-10 min-w-36" data-testid={`service-name-input-${tid}`} onChange={(e) => setForm({ ...form, name: e.target.value })} /></TableCell>
      <TableCell><Input type="number" min={5} max={240} step={5} value={form.duration_min} className="ml-auto h-10 w-20 text-right tnum" data-testid={`service-duration-input-${tid}`} onChange={(e) => setForm({ ...form, duration_min: Number(e.target.value) })} /></TableCell>
      <TableCell><Input type="number" min={0} step={0.5} value={form.price} className="ml-auto h-10 w-20 text-right tnum" data-testid={`service-price-input-${tid}`} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} /></TableCell>
      <TableCell className="text-right whitespace-nowrap">
        <Button size="sm" disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(form)} data-testid={`service-save-button-${tid}`}>
          {save.isPending ? <Loader2 className="animate-spin" /> : s ? <Save /> : <Plus />} {s ? "Salva" : "Aggiungi"}
        </Button>
        {s && <Button variant="ghost" size="icon-sm" aria-label="Annulla" onClick={() => setEditing(false)}><X /></Button>}
      </TableCell>
    </TableRow>
  );
}

function BarberCard({ b, index }: { b: Barber; index: number }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<BarberUpdate>({ name: b.name, title: b.title });
  const save = useMutation({
    mutationFn: (body: BarberUpdate) => apiPut<Barber>(`/staff/barbers/${b.id}`, body),
    onSuccess: () => { toast.success("Barbiere aggiornato"); void qc.invalidateQueries({ queryKey: ["shop"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="rounded-xl border bg-card p-4" data-testid={`barber-card-${b.id}`}>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Poltrona {index + 1}</p>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>Nome mostrato ai clienti</Label>
          <Input className="h-11" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid={`barber-name-input-${b.id}`} />
        </div>
        <div className="space-y-1.5">
          <Label>Ruolo</Label>
          <Input className="h-11" value={form.title} placeholder="Es. Titolare" onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid={`barber-title-input-${b.id}`} />
        </div>
        <Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(form)} data-testid={`barber-save-button-${b.id}`}>
          {save.isPending && <Loader2 className="animate-spin" />} Salva
        </Button>
      </div>
    </div>
  );
}

function HoursEditor({ hours }: { hours: Hours }) {
  const qc = useQueryClient();
  const [days, setDays] = useState(hours.days);
  const save = useMutation({
    mutationFn: (body: Hours) => apiPut<Hours>("/staff/hours", body),
    onSuccess: () => { toast.success("Orari salvati"); void qc.invalidateQueries({ queryKey: ["shop"] }); },
    onError: (e) => toast.error(errMsg(e, "Controlla gli orari")),
  });
  const setRange = (wd: number, ri: number, key: "start" | "end", val: string) =>
    setDays(days.map((d) => (d.weekday === wd ? { ...d, ranges: d.ranges.map((r, j) => (j === ri ? { ...r, [key]: val } : r)) } : d)));
  return (
    <div className="space-y-2" data-testid="hours-editor">
      {days.map((d) => (
        <div key={d.weekday} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3" data-testid={`hours-day-${d.weekday}`}>
          <label className="flex w-36 items-center gap-2 text-sm font-medium">
            <Checkbox checked={d.ranges.length > 0} data-testid={`hours-open-checkbox-${d.weekday}`}
              onCheckedChange={(c: boolean) => setDays(days.map((x) => (x.weekday === d.weekday ? { ...x, ranges: c ? [{ start: "09:00", end: "13:00" }] : [] } : x)))} />
            {WEEKDAYS[d.weekday]}
          </label>
          {d.ranges.length === 0 && <span className="text-sm text-muted-foreground">Chiuso</span>}
          {d.ranges.map((r, ri) => (
            <div key={ri} className="flex items-center gap-1.5">
              <Input type="time" step={900} className="h-10 w-28 tnum" value={r.start} data-testid={`hours-start-${d.weekday}-${ri}`} onChange={(e) => setRange(d.weekday, ri, "start", e.target.value)} />
              <span className="text-muted-foreground">–</span>
              <Input type="time" step={900} className="h-10 w-28 tnum" value={r.end} data-testid={`hours-end-${d.weekday}-${ri}`} onChange={(e) => setRange(d.weekday, ri, "end", e.target.value)} />
              <Button variant="ghost" size="icon-sm" aria-label="Rimuovi fascia"
                onClick={() => setDays(days.map((x) => (x.weekday === d.weekday ? { ...x, ranges: x.ranges.filter((_, j) => j !== ri) } : x)))}><X /></Button>
            </div>
          ))}
          {d.ranges.length > 0 && d.ranges.length < 3 && (
            <Button variant="outline" size="sm" data-testid={`hours-add-range-${d.weekday}`}
              onClick={() => setDays(days.map((x) => (x.weekday === d.weekday ? { ...x, ranges: [...x.ranges, { start: "15:00", end: "19:30" }] } : x)))}>
              <Plus /> Fascia
            </Button>
          )}
        </div>
      ))}
      <Button className="mt-2" disabled={save.isPending} onClick={() => save.mutate({ days })} data-testid="hours-save-button">
        {save.isPending && <Loader2 className="animate-spin" />} Salva orari
      </Button>
    </div>
  );
}

function UsersTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["staff-users"], queryFn: () => apiGet<UsersList>("/staff/users") });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => apiPatch<UserRow>(`/staff/users/${id}/role`, { role }),
    onSuccess: () => { toast.success("Ruolo aggiornato"); void qc.invalidateQueries({ queryKey: ["staff-users"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="rounded-xl border bg-card">
      <p className="border-b p-4 text-sm text-muted-foreground">Per dare accesso all'agenda al collaboratore: fallo registrare dall'app, poi imposta qui il suo ruolo su "Staff".</p>
      {q.isPending && <div className="h-32 animate-pulse bg-muted/50" />}
      {q.isError && <p className="p-4 text-sm text-muted-foreground">Utenti non disponibili.</p>}
      {q.data && (
        <Table>
          <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Email</TableHead><TableHead>Telefono</TableHead><TableHead className="w-36">Ruolo</TableHead></TableRow></TableHeader>
          <TableBody>
            {q.data.users.map((u) => (
              <TableRow key={u.user_id} data-testid={`user-row-${u.user_id}`}>
                <TableCell className="font-medium whitespace-normal">{`${u.first_name} ${u.last_name}`.trim() || "—"}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell className="tnum whitespace-nowrap">{u.phone || "—"}</TableCell>
                <TableCell>
                  <Select value={u.role} onValueChange={(v: string) => setRole.mutate({ id: u.user_id, role: v })}>
                    <SelectTrigger className="h-9 w-32" data-testid={`user-role-select-${u.user_id}`}><SelectValue>{(v) => ROLE_LABEL[v as string] ?? v}</SelectValue></SelectTrigger>
                    <SelectContent>{q.data.roles.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r] ?? r}</SelectItem>)}</SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

export default function StaffSettings() {
  const shop = useShop();
  return (
    <StaffLayout>
      <h1 className="mb-4 text-xl font-semibold sm:text-2xl">Impostazioni</h1>
      <Tabs defaultValue="servizi">
        <TabsList className="mb-4" data-testid="settings-tabs">
          <TabsTrigger value="servizi" data-testid="settings-tab-services">Servizi</TabsTrigger>
          <TabsTrigger value="barbieri" data-testid="settings-tab-barbers">Barbieri</TabsTrigger>
          <TabsTrigger value="orari" data-testid="settings-tab-hours">Orari</TabsTrigger>
          <TabsTrigger value="utenti" data-testid="settings-tab-users">Utenti</TabsTrigger>
        </TabsList>
        <TabsContent value="servizi">
          <div className="rounded-xl border bg-card">
            {shop.isPending && <div className="h-40 animate-pulse bg-muted/50" />}
            {shop.data && (
              <Table>
                <TableHeader><TableRow><TableHead>Servizio</TableHead><TableHead className="text-right">Durata</TableHead><TableHead className="text-right">Prezzo</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {shop.data.services.map((s) => <ServiceRow key={s.id} s={s} />)}
                  <ServiceRow s={null} />
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
        <TabsContent value="barbieri">
          <div className="grid gap-4 sm:grid-cols-2">{shop.data?.barbers.map((b, i) => <BarberCard key={b.id} b={b} index={i} />)}</div>
        </TabsContent>
        <TabsContent value="orari">{shop.data && <HoursEditor hours={shop.data.hours} />}</TabsContent>
        <TabsContent value="utenti"><UsersTab /></TabsContent>
      </Tabs>
    </StaffLayout>
  );
}
