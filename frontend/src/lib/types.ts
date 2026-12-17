// TS mirrors of backend/models/shop.py — keep in sync by hand.
export interface Barber { id: string; name: string; title: string; order: number }
export interface BarberUpdate { name: string; title: string }
export interface Service { id: string; name: string; duration_min: number; price: number; order: number }
export interface ServiceIn { name: string; duration_min: number; price: number }
export interface TimeRange { start: string; end: string }
export interface DayHours { weekday: number; ranges: TimeRange[] }
export interface Hours { days: DayHours[] }
export interface PublicInfo {
  shop_name: string;
  today: string;
  barbers: Barber[];
  services: Service[];
  hours: Hours;
}
export interface Me {
  user_id: string;
  role: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  profile_complete: boolean;
}
export interface ProfileIn { first_name: string; last_name: string; phone: string }
export interface Availability { date: string; barber_id: string; service_id: string; closed: boolean; slots: string[] }
export interface BookingIn { service_id: string; barber_id: string; date: string; start: string; notes: string }
export interface StaffBookingIn extends BookingIn { client_name: string; client_phone: string }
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
  status: "confermato" | "cancellato";
  created_at: string;
}
export interface UserRow { user_id: string; email: string; first_name: string; last_name: string; phone: string; role: string }
export interface UsersList { roles: string[]; users: UserRow[] }
export interface RoleIn { role: string }
