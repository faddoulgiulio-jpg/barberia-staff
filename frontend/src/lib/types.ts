// TS mirrors of backend/models/shop.py — keep in sync by hand.
export interface Barber { id: string; name: string; title: string; order: number }
export interface BarberUpdate { name: string; title: string }
export interface Service {
  id: string;
  name: string;
  duration_min: number;
  price: number;
  order: number;
  loyalty_eligible: boolean;
  color: string;
}
export interface ServiceIn { name: string; duration_min: number; price: number; loyalty_eligible: boolean; color: string }
export interface TimeRange { start: string; end: string }
export interface DayHours { weekday: number; ranges: TimeRange[] }
export interface Hours { days: DayHours[] }
export interface Contacts { address: string; phone: string; instagram: string; whatsapp: string }
export interface Theme { background: string; accent: string }
export interface MediaItem { id: string; kind: "photo" | "logo"; url: string }
export interface PublicInfo {
  shop_name: string;
  today: string;
  barbers: Barber[];
  services: Service[];
  hours: Hours;
  contacts: Contacts;
  theme: Theme;
  photos: MediaItem[];
  logo_url: string | null;
  stamps_required: number;
  reward_price: number;
}
export interface Me {
  user_id: string;
  role: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  profile_complete: boolean;
  blocked: boolean;
  stamps: number;
  reward_ready: boolean;
  unread: number;
}
export interface ProfileIn { first_name: string; last_name: string; phone: string }
export interface Availability { date: string; barber_id: string; service_id: string; closed: boolean; slots: string[]; closed_reason: string | null }
export type RepeatDays = 7 | 14 | 21 | 28;
export interface BookingIn {
  service_id: string;
  barber_id: string;
  date: string;
  start: string;
  notes: string;
  repeat_every_days: RepeatDays | null;
  repeat_count: number;
}
export interface StaffBookingIn extends BookingIn { client_user_id: string | null; client_name: string; client_phone: string }
export type AppointmentStatus = "confermato" | "cancellato" | "assente";
export interface Appointment {
  id: string;
  barber_id: string;
  barber_name: string;
  service_id: string;
  service_name: string;
  duration_min: number;
  price: number;
  date: string;
  start: string;
  end: string;
  client_user_id: string | null;
  client_name: string;
  client_phone: string;
  client_email: string;
  notes: string;
  status: AppointmentStatus;
  reward: boolean;
  color: string;
  series_id: string | null;
  repeat_every_days: number | null;
  stamp_confirmed: boolean;
  created_at: string;
}
export interface StampConfirmIn { confirmed: boolean }
export interface BookingResult { appointments: Appointment[]; skipped: string[] }
export interface PushKey { public_key: string }
export interface PushSubIn { endpoint: string; keys: { p256dh: string; auth: string } }
export interface PushUnsubIn { endpoint: string }
export interface StaffNotice { id: string; kind: "prenotazione" | "disdetta" | "spostamento" | "messaggio"; text: string; appointment_id: string | null; date: string | null; created_at: string }
export interface StaffNotices { unread: number; items: StaffNotice[] }
export interface StatusIn { status: "confermato" | "assente" }
export interface UserRow { user_id: string; email: string; first_name: string; last_name: string; phone: string; role: string }
export interface UsersList { roles: string[]; users: UserRow[] }
export interface RoleIn { role: string }
export interface ClientRow {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  blocked: boolean;
  stamps: number;
  visits: number;
}
export interface StampAdjustIn { delta: number }
export interface BlockIn { blocked: boolean }
export interface MessageIn { to_user_id: string | null; title: string; body: string }
export interface Message {
  id: string; to_user_id: string | null; to_name: string; title: string; body: string; created_at: string;
  from_role: "staff" | "cliente"; from_user_id: string | null; from_name: string;
}
export interface ClientMessageIn { body: string }

// ---- notifications panel (mirrors models/shop.py NotifSetting*) ----
export interface NotifSetting {
  key: string; label: string; audience: "staff" | "cliente"; description: string; enabled: boolean;
  title: string; body: string; offset_min: number | null; offset_range: number[] | null; variables: string[];
}
export interface NotifSettingIn { enabled: boolean; title: string; body: string; offset_min: number | null }
export interface NotifTestResult { web: number; native: number; title: string; body: string }
export interface NativePushIn { platform: "ios" | "android"; device_token: string }
export interface NativePushOut { device_token: string }

// ---- waitlist (mirrors WaitlistIn / WaitlistItem) ----
export interface WaitlistIn {
  dates: string[]; weekdays: number[]; time_from: string; time_to: string;
  service_id: string | null; barber_id: string | null;
}
export interface WaitlistItem extends WaitlistIn {
  id: string; service_name: string | null; barber_name: string | null; notified_count: number; created_at: string;
}
export interface RescheduleIn { barber_id: string; date: string; start: string }

// ---- ferie / chiusure / pause (mirrors ClosureIn / Closure) ----
export interface ClosureIn {
  barber_id: string | null; date_from: string; date_to: string; start: string | null; end: string | null; reason: string;
}
export interface Closure extends ClosureIn { id: string; barber_name: string | null; conflicts: Appointment[] }
