import { useSearchParams } from "react-router-dom";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import StaffLayout from "@/components/StaffLayout";
import NotifSettingsTab from "@/components/NotifSettingsTab";
import ClosuresTab from "@/components/Closures";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload } from "@/lib/api";
import { compressImage } from "@/lib/image";
import { applyTheme } from "@/components/ThemeApplier";
import { durLabel, errMsg, euro, SERVICE_COLORS, useShop, WEEKDAYS } from "@/lib/shop";
import { cn } from "@/lib/utils";
import type { Barber, BarberUpdate, Contacts, Theme, Hours, MediaItem, Service, ServiceIn, UserRow, UsersList } from "@/lib/types";

const ROLE_LABEL: Record<string, string> = { staff: "Staff", cliente: "Cliente" };
const DURATIONS = Array.from({ length: 12 }, (_, i) => (i + 1) * 15);
const EMPTY: ServiceIn = { name: "", duration_min: 45, price: 18, loyalty_eligible: false, color: SERVICE_COLORS[0] };

function ColorPick({ value, onChange, tid }: { value: string; onChange: (c: string) => void; tid: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {SERVICE_COLORS.map((c) => (
        <button key={c} type="button" aria-label={c} onClick={() => onChange(c)} data-testid={`${tid}-color-${c.slice(1)}`}
          className={cn("size-6 rounded-full transition-transform", value === c ? "scale-110 ring-2 ring-white" : "opacity-70 hover:opacity-100")}
          style={{ background: c }} />
      ))}
    </div>
  );
}

function ServiceRow({ s }: { s: Service | null }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(s === null);
  const [form, setForm] = useState<ServiceIn>(s ? { name: s.name, duration_min: s.duration_min, price: s.price, loyalty_eligible: s.loyalty_eligible, color: s.color } : EMPTY);
  const done = () => void qc.invalidateQueries({ queryKey: ["shop"] });
  const save = useMutation({
    mutationFn: (body: ServiceIn) => (s ? apiPut<Service>(`/staff/services/${s.id}`, body) : apiPost<Service>("/staff/services", body)),
    onSuccess: () => { toast.success("Servizio salvato"); done(); if (s) setEditing(false); else setForm(EMPTY); },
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
        <TableCell className="whitespace-normal"><span className="flex items-center gap-2 font-medium"><span className="size-3 rounded-full" style={{ background: s.color }} />{s.name}</span>
          {s.loyalty_eligible && <span className="text-xs text-primary">Premio tessera</span>}</TableCell>
        <TableCell className="text-right tnum">{durLabel(s.duration_min)}</TableCell>
        <TableCell className="text-right tnum">{euro(s.price)}</TableCell>
        <TableCell className="text-right whitespace-nowrap">
          <Button variant="ghost" size="icon-sm" aria-label="Modifica" onClick={() => setEditing(true)} data-testid={`service-edit-button-${tid}`}><Pencil /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Elimina" className="text-destructive" disabled={del.isPending} data-testid={`service-delete-button-${tid}`}
            onClick={() => { if (window.confirm(`Eliminare "${s.name}"?`)) del.mutate(); }}><Trash2 /></Button>
        </TableCell>
      </TableRow>
    );
  return (
    <TableRow data-testid={`service-row-${tid}`}>
      <TableCell className="space-y-2 whitespace-normal">
        <Input value={form.name} placeholder="Nome servizio" className="h-10 min-w-40" data-testid={`service-name-input-${tid}`} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <ColorPick value={form.color} onChange={(color) => setForm({ ...form, color })} tid={`service-${tid}`} />
        <label className="flex items-center gap-2 text-xs"><Checkbox checked={form.loyalty_eligible} onCheckedChange={(c: boolean) => setForm({ ...form, loyalty_eligible: c })} data-testid={`service-loyalty-checkbox-${tid}`} /> Vale come premio tessera</label>
      </TableCell>
      <TableCell className="text-right align-top">
        <Select value={String(form.duration_min)} onValueChange={(v: string) => setForm({ ...form, duration_min: Number(v) })}>
          <SelectTrigger className="ml-auto h-10 w-24" data-testid={`service-duration-select-${tid}`}><SelectValue>{(v) => durLabel(Number(v))}</SelectValue></SelectTrigger>
          <SelectContent>{DURATIONS.map((d) => <SelectItem key={d} value={String(d)}>{durLabel(d)}</SelectItem>)}</SelectContent>
        </Select>
      </TableCell>
      <TableCell className="align-top"><Input type="number" min={0} step={0.5} value={form.price} className="ml-auto h-10 w-20 text-right tnum" data-testid={`service-price-input-${tid}`} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} /></TableCell>
      <TableCell className="text-right align-top whitespace-nowrap">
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
    onSuccess: () => { toast.success("Barbiere aggiornato"); void qc.invalidateQueries({ queryKey: ["shop"] }); void qc.invalidateQueries({ queryKey: ["agenda"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="space-y-3 rounded-2xl bg-card p-4" data-testid={`barber-card-${b.id}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Colonna {index + 1}</p>
      <div className="space-y-1.5"><Label>Nome</Label>
        <Input className="h-11" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid={`barber-name-input-${b.id}`} /></div>
      <div className="space-y-1.5"><Label>Ruolo</Label>
        <Input className="h-11" value={form.title} placeholder="Es. Titolare" onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid={`barber-title-input-${b.id}`} /></div>
      <Button disabled={!form.name.trim() || save.isPending} onClick={() => save.mutate(form)} data-testid={`barber-save-button-${b.id}`}>
        {save.isPending && <Loader2 className="animate-spin" />} Salva
      </Button>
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
  const upd = (wd: number, fn: (r: Hours["days"][number]["ranges"]) => Hours["days"][number]["ranges"]) =>
    setDays(days.map((d) => (d.weekday === wd ? { ...d, ranges: fn(d.ranges) } : d)));
  return (
    <div className="space-y-2" data-testid="hours-editor">
      <p className="rounded-2xl border border-primary/30 bg-primary-container p-4 text-sm text-on-primary-container" data-testid="hours-calendar-note">
        Il calendario non va creato: continua da solo, giorno dopo giorno e anno dopo anno. Gli orari settimanali qui sotto valgono per tutte le date future.
      </p>
      {days.map((d) => (
        <div key={d.weekday} className="flex flex-wrap items-center gap-3 rounded-2xl bg-card px-4 py-3" data-testid={`hours-day-${d.weekday}`}>
          <label className="flex w-36 items-center gap-2 text-sm font-medium">
            <Checkbox checked={d.ranges.length > 0} data-testid={`hours-open-checkbox-${d.weekday}`}
              onCheckedChange={(c: boolean) => upd(d.weekday, () => (c ? [{ start: "09:00", end: "13:00" }] : []))} />
            {WEEKDAYS[d.weekday]}
          </label>
          {d.ranges.length === 0 && <span className="text-sm text-muted-foreground">Chiuso</span>}
          {d.ranges.map((r, ri) => (
            <div key={ri} className="flex items-center gap-1.5">
              <Input type="time" step={900} className="h-10 w-28 tnum" value={r.start} data-testid={`hours-start-${d.weekday}-${ri}`}
                onChange={(e) => upd(d.weekday, (rs) => rs.map((x, j) => (j === ri ? { ...x, start: e.target.value } : x)))} />
              <span className="text-muted-foreground">–</span>
              <Input type="time" step={900} className="h-10 w-28 tnum" value={r.end} data-testid={`hours-end-${d.weekday}-${ri}`}
                onChange={(e) => upd(d.weekday, (rs) => rs.map((x, j) => (j === ri ? { ...x, end: e.target.value } : x)))} />
              <Button variant="ghost" size="icon-sm" aria-label="Rimuovi fascia" onClick={() => upd(d.weekday, (rs) => rs.filter((_, j) => j !== ri))}><X /></Button>
            </div>
          ))}
          {d.ranges.length > 0 && d.ranges.length < 3 && (
            <Button variant="outline" size="sm" data-testid={`hours-add-range-${d.weekday}`} onClick={() => upd(d.weekday, (rs) => [...rs, { start: "15:00", end: "19:30" }])}>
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

function MediaTab() {
  const qc = useQueryClient();
  const shop = useShop();
  const logoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"logo" | "photo" | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["shop"] });
  const upload = async (kind: "logo" | "photo", files: FileList | null) => {
    if (!files?.length) return;
    setBusy(kind);
    try {
      for (const f of Array.from(files)) {
        if (!f.type.startsWith("image/")) { toast.error(`${f.name}: non è un'immagine`); continue; }
        const blob = await compressImage(f, kind === "logo" ? 800 : 1800, kind === "logo" ? "image/png" : "image/jpeg");
        const form = new FormData();
        form.append("file", blob, kind === "logo" ? "logo.png" : "foto.jpg");
        await apiUpload<MediaItem>(`/staff/media?kind=${kind}`, form);
      }
      toast.success(kind === "logo" ? "Logo aggiornato" : "Foto caricate");
      refresh();
    } catch (e) {
      toast.error(errMsg(e, "Caricamento non riuscito"));
    } finally {
      setBusy(null);
    }
  };
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/staff/media/${id}`),
    onSuccess: () => { toast.success("Immagine rimossa"); refresh(); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <section className="rounded-2xl bg-card p-5" data-testid="logo-section">
        <h3 className="font-semibold">Logo</h3>
        <p className="mb-4 text-sm text-muted-foreground">Appare grande nel banner della home.</p>
        <div className="grid aspect-square place-items-center rounded-xl bg-white/5">
          {shop.data?.logo_url ? <img src={shop.data.logo_url} alt="Logo" className="size-3/4 object-contain" data-testid="logo-preview" />
            : <span className="text-sm text-muted-foreground">Nessun logo</span>}
        </div>
        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => { void upload("logo", e.target.files); e.target.value = ""; }} data-testid="logo-file-input" />
        <Button className="mt-4 w-full" disabled={busy !== null} onClick={() => logoInput.current?.click()} data-testid="logo-upload-button">
          {busy === "logo" ? <Loader2 className="animate-spin" /> : <ImagePlus />} {shop.data?.logo_url ? "Cambia logo" : "Carica logo"}
        </Button>
      </section>
      <section className="rounded-2xl bg-card p-5" data-testid="photos-section">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="font-semibold">Foto del banner</h3>
            <p className="text-sm text-muted-foreground">Negozio, staff, lavori: scorrono da sole nella home.</p></div>
          <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { void upload("photo", e.target.files); e.target.value = ""; }} data-testid="photo-file-input" />
          <Button disabled={busy !== null} onClick={() => photoInput.current?.click()} data-testid="photo-upload-button">
            {busy === "photo" ? <Loader2 className="animate-spin" /> : <ImagePlus />} Aggiungi foto
          </Button>
        </div>
        {shop.data?.photos.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="photos-empty">Nessuna foto caricata.</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shop.data?.photos.map((p) => (
            <li key={p.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl" data-testid={`photo-item-${p.id}`}>
              <img src={p.url} alt="" className="size-full object-cover" />
              <Button variant="destructive" size="icon-sm" aria-label="Rimuovi foto" className="absolute top-2 right-2" data-testid={`photo-delete-${p.id}`}
                onClick={() => { if (window.confirm("Rimuovere questa foto?")) del.mutate(p.id); }}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ContactsTab({ initial }: { initial: Contacts }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(initial);
  const save = useMutation({
    mutationFn: (b: Contacts) => apiPut<Contacts>("/staff/contacts", b),
    onSuccess: () => { toast.success("Contatti salvati"); void qc.invalidateQueries({ queryKey: ["shop"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const fields: [keyof Contacts, string, string][] = [
    ["address", "Indirizzo", "Via Roma 1, Città"], ["phone", "Telefono", "+39 …"],
    ["whatsapp", "WhatsApp", "333 1234567"], ["instagram", "Instagram", "@lofficinadelbarbiere"],
  ];
  return (
    <div className="max-w-lg space-y-3 rounded-2xl bg-card p-5" data-testid="contacts-form">
      {fields.map(([k, label, ph]) => (
        <div key={k} className="space-y-1.5"><Label>{label}</Label>
          <Input className="h-11" value={form[k]} placeholder={ph} onChange={(e) => setForm({ ...form, [k]: e.target.value })} data-testid={`contacts-${k}-input`} /></div>
      ))}
      <Button disabled={save.isPending} onClick={() => save.mutate(form)} data-testid="contacts-save-button">
        {save.isPending && <Loader2 className="animate-spin" />} Salva contatti
      </Button>
    </div>
  );
}

const PRESETS: { name: string; accent: string }[] = [
  { name: "Verde militare", accent: "#8a9a5b" }, { name: "Tortora", accent: "#c9b29a" }, { name: "Oro", accent: "#e8b45a" },
  { name: "Beige", accent: "#e4c79a" }, { name: "Bordeaux", accent: "#b5485a" }, { name: "Blu", accent: "#5b8fd6" }, { name: "Bianco", accent: "#f2f2f2" },
];
const BACKGROUNDS: { name: string; bg: string }[] = [
  { name: "Nero", bg: "#161616" }, { name: "Nero assoluto", bg: "#0a0a0a" }, { name: "Antracite", bg: "#24262a" }, { name: "Verde scuro", bg: "#1a1f16" }, { name: "Marrone scuro", bg: "#1f1915" },
];

function ColorsTab({ initial }: { initial: Theme }) {
  const qc = useQueryClient();
  const [t, setT] = useState(initial);
  const preview = (n: Theme) => { setT(n); applyTheme(n); };
  const save = useMutation({
    mutationFn: (b: Theme) => apiPut<Theme>("/staff/theme", b),
    onSuccess: () => { toast.success("Colori salvati per tutta l'app"); void qc.invalidateQueries({ queryKey: ["shop"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const Swatch = ({ color, active, onClick, label, tid }: { color: string; active: boolean; onClick: () => void; label: string; tid: string }) => (
    <button type="button" onClick={onClick} data-testid={tid} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors", active ? "border-primary bg-primary-container" : "hover:border-primary/50")}>
      <span className="size-5 rounded-full border border-white/20" style={{ background: color }} />{label}
    </button>
  );
  return (
    <div className="max-w-2xl space-y-5" data-testid="colors-tab">
      <section className="rounded-2xl bg-card p-5">
        <h3 className="font-semibold">Colore principale (sfondo)</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {BACKGROUNDS.map((b) => <Swatch key={b.bg} color={b.bg} label={b.name} active={t.background === b.bg} onClick={() => preview({ ...t, background: b.bg })} tid={`theme-bg-${b.bg.slice(1)}`} />)}
          <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">Altro <input type="color" value={t.background} onChange={(e) => preview({ ...t, background: e.target.value })} data-testid="theme-bg-custom" className="size-6 cursor-pointer bg-transparent" /></label>
        </div>
      </section>
      <section className="rounded-2xl bg-card p-5">
        <h3 className="font-semibold">Colore a contrasto</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => <Swatch key={p.accent} color={p.accent} label={p.name} active={t.accent === p.accent} onClick={() => preview({ ...t, accent: p.accent })} tid={`theme-accent-${p.accent.slice(1)}`} />)}
          <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">Altro <input type="color" value={t.accent} onChange={(e) => preview({ ...t, accent: e.target.value })} data-testid="theme-accent-custom" className="size-6 cursor-pointer bg-transparent" /></label>
        </div>
      </section>
      <div className="flex items-center gap-3 rounded-2xl bg-card p-4">
        <span className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Anteprima pulsante</span>
        <span className="text-primary">Testo a contrasto</span>
        <Button className="ml-auto" disabled={save.isPending} onClick={() => save.mutate(t)} data-testid="theme-save-button">
          {save.isPending && <Loader2 className="animate-spin" />} Salva colori
        </Button>
      </div>
    </div>
  );
}

function StaffUsersTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["staff-users"], queryFn: () => apiGet<UsersList>("/staff/users") });
  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => apiPatch<UserRow>(`/staff/users/${id}/role`, { role }),
    onSuccess: () => { toast.success("Ruolo aggiornato"); void qc.invalidateQueries({ queryKey: ["staff-users"] }); void qc.invalidateQueries({ queryKey: ["staff-clients"] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="rounded-2xl bg-card">
      <p className="border-b p-4 text-sm text-muted-foreground">Per dare accesso all'agenda al collaboratore: si registra dall'app, poi qui imposti il suo ruolo su "Staff".</p>
      {q.isPending && <div className="h-32 animate-pulse bg-muted/50" />}
      {q.data && (
        <Table>
          <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Email</TableHead><TableHead className="w-36">Ruolo</TableHead></TableRow></TableHeader>
          <TableBody>
            {q.data.users.map((u) => (
              <TableRow key={u.user_id} data-testid={`user-row-${u.user_id}`}>
                <TableCell className="font-medium whitespace-normal">{`${u.first_name} ${u.last_name}`.trim() || "—"}</TableCell>
                <TableCell>{u.email}</TableCell>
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

const TAB_IDS = ["avvisi", "ferie", "servizi", "foto", "barbieri", "orari", "contatti", "colori", "staff"];

export default function StaffSettings() {
  const [params] = useSearchParams();
  const shop = useShop();
  return (
    <StaffLayout title="Impostazioni">
      <Tabs key={params.get("tab") ?? ""} defaultValue={TAB_IDS.includes(params.get("tab") ?? "") ? params.get("tab")! : "servizi"}>
        <TabsList className="no-scrollbar mb-4 max-w-full justify-start overflow-x-auto" data-testid="settings-tabs">
          <TabsTrigger value="avvisi" data-testid="settings-tab-notifications">Avvisi</TabsTrigger>
          <TabsTrigger value="ferie" data-testid="settings-tab-closures">Ferie e pause</TabsTrigger>
          <TabsTrigger value="servizi" data-testid="settings-tab-services">Servizi</TabsTrigger>
          <TabsTrigger value="foto" data-testid="settings-tab-media">Foto e logo</TabsTrigger>
          <TabsTrigger value="barbieri" data-testid="settings-tab-barbers">Barbieri</TabsTrigger>
          <TabsTrigger value="orari" data-testid="settings-tab-hours">Orari</TabsTrigger>
          <TabsTrigger value="contatti" data-testid="settings-tab-contacts">Contatti</TabsTrigger>
          <TabsTrigger value="colori" data-testid="settings-tab-colors">Colori</TabsTrigger>
          <TabsTrigger value="staff" data-testid="settings-tab-staff">Staff</TabsTrigger>
        </TabsList>
        <TabsContent value="servizi">
          <div className="rounded-2xl bg-card">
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
        <TabsContent value="foto"><MediaTab /></TabsContent>
        <TabsContent value="barbieri">
          <div className="grid gap-4 sm:grid-cols-2">{shop.data?.barbers.map((b, i) => <BarberCard key={b.id} b={b} index={i} />)}</div>
        </TabsContent>
        <TabsContent value="orari">{shop.data && <HoursEditor hours={shop.data.hours} />}</TabsContent>
        <TabsContent value="contatti">{shop.data && <ContactsTab initial={shop.data.contacts} />}</TabsContent>
        <TabsContent value="ferie"><ClosuresTab /></TabsContent>
        <TabsContent value="avvisi"><NotifSettingsTab /></TabsContent>
        <TabsContent value="colori">{shop.data && <ColorsTab initial={shop.data.theme} />}</TabsContent>
        <TabsContent value="staff"><StaffUsersTab /></TabsContent>
      </Tabs>
    </StaffLayout>
  );
}
