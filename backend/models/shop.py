from datetime import datetime
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, Field, model_validator

HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"
DATE = r"^\d{4}-\d{2}-\d{2}$"
COLOR = r"^#[0-9a-fA-F]{6}$"


class Barber(BaseModel):
    id: str
    name: str
    title: str
    order: int


class BarberUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    title: str = Field(default="", max_length=40)


class Service(BaseModel):
    id: str
    name: str
    duration_min: int
    price: float
    order: int
    loyalty_eligible: bool = False
    color: str = "#1d7fc4"


class ServiceIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    duration_min: int = Field(ge=15, le=240, multiple_of=15)
    price: float = Field(ge=0, le=1000)
    loyalty_eligible: bool = False
    color: str = Field(default="#1d7fc4", pattern=COLOR)


class TimeRange(BaseModel):
    start: str = Field(pattern=HHMM)
    end: str = Field(pattern=HHMM)


class DayHours(BaseModel):
    weekday: int = Field(ge=0, le=6)  # 0 = lunedì
    ranges: list[TimeRange]


class Hours(BaseModel):
    days: list[DayHours]


class Contacts(BaseModel):
    address: str = Field(default="", max_length=160)
    phone: str = Field(default="", max_length=30)
    instagram: str = Field(default="", max_length=80)
    whatsapp: str = Field(default="", max_length=30)


class Theme(BaseModel):
    background: str = Field(default="#161616", pattern=COLOR)  # main colour (dark)
    accent: str = Field(default="#8a9a5b", pattern=COLOR)      # contrast colour (verde militare)


class MediaItem(BaseModel):
    id: str
    kind: Literal["photo", "logo"]
    url: str


class PublicInfo(BaseModel):
    shop_name: str
    today: str
    barbers: list[Barber]
    services: list[Service]
    hours: Hours
    contacts: Contacts
    theme: Theme
    photos: list[MediaItem]
    logo_url: Optional[str] = None
    stamps_required: int
    reward_price: float


class Me(BaseModel):
    user_id: str
    role: str
    email: str
    first_name: str
    last_name: str
    phone: str
    profile_complete: bool
    blocked: bool
    stamps: int
    reward_ready: bool
    unread: int


class ProfileIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=40)
    last_name: str = Field(min_length=1, max_length=40)
    phone: str = Field(min_length=6, max_length=20, pattern=r"^\+?[0-9 ]{6,20}$")


class Availability(BaseModel):
    date: str
    barber_id: str
    service_id: str
    closed: bool
    slots: list[str]
    closed_reason: Optional[str] = None


class BookingIn(BaseModel):
    service_id: str
    barber_id: str
    date: str = Field(pattern=DATE)
    start: str = Field(pattern=HHMM)
    notes: str = Field(default="", max_length=200)
    repeat_every_days: Optional[Literal[7, 14, 21, 28]] = None
    repeat_count: int = Field(default=1, ge=1, le=12)  # total appointments in the series


class StaffBookingIn(BookingIn):
    client_user_id: Optional[str] = None
    client_name: str = Field(default="", max_length=80)
    client_phone: str = Field(default="", max_length=20)


AppointmentStatus = Literal["confermato", "cancellato", "assente"]


class Appointment(BaseModel):
    id: str
    barber_id: str
    barber_name: str
    service_id: str
    service_name: str
    duration_min: int
    price: float
    date: str
    start: str
    end: str
    client_user_id: Optional[str] = None
    client_name: str
    client_phone: str
    client_email: str = ""
    notes: str = ""
    status: AppointmentStatus
    reward: bool = False
    color: str = "#1d7fc4"
    series_id: Optional[str] = None
    repeat_every_days: Optional[int] = None
    stamp_confirmed: bool = False
    created_at: datetime


class BookingResult(BaseModel):
    appointments: list[Appointment]
    skipped: list[str]  # dates of the series that were taken or closed


class PushKey(BaseModel):
    public_key: str


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSubIn(BaseModel):
    endpoint: str = Field(pattern=r"^https://", max_length=1000)
    keys: PushKeys


class PushUnsubIn(BaseModel):
    endpoint: str = Field(max_length=1000)


class StaffNotice(BaseModel):
    id: str
    kind: Literal["prenotazione", "disdetta", "spostamento", "messaggio"]
    text: str
    appointment_id: Optional[str] = None
    date: Optional[str] = None
    created_at: datetime


class StaffNotices(BaseModel):
    unread: int
    items: list[StaffNotice]


class StampConfirmIn(BaseModel):
    confirmed: bool


class StatusIn(BaseModel):
    status: Literal["confermato", "assente"]


class UserRow(BaseModel):
    user_id: str
    email: str
    first_name: str
    last_name: str
    phone: str
    role: str


class UsersList(BaseModel):
    roles: list[str]
    users: list[UserRow]


class RoleIn(BaseModel):
    role: str


class ClientRow(BaseModel):
    user_id: str
    email: str
    first_name: str
    last_name: str
    phone: str
    blocked: bool
    stamps: int
    visits: int


class StampAdjustIn(BaseModel):
    delta: int = Field(ge=-10, le=10)


class BlockIn(BaseModel):
    blocked: bool


class MessageIn(BaseModel):
    to_user_id: Optional[str] = None  # None = tutti i clienti
    title: str = Field(min_length=1, max_length=80)
    body: str = Field(min_length=1, max_length=1000)


class ClientMessageIn(BaseModel):
    body: str = Field(min_length=1, max_length=1000)


STAFF_INBOX = "__staff__"  # to_user_id of messages written by a client to the shop


class Message(BaseModel):
    id: str
    to_user_id: Optional[str] = None
    to_name: str
    title: str
    body: str
    created_at: datetime
    from_role: Literal["staff", "cliente"] = "staff"
    from_user_id: Optional[str] = None
    from_name: str = "L'officina del barbiere"


# ---------- notification settings (staff panel) ----------
class NotifSetting(BaseModel):
    key: str
    label: str
    audience: Literal["staff", "cliente"]
    description: str
    enabled: bool
    title: str
    body: str
    offset_min: Optional[int] = None  # reminders only: minutes before the appointment
    offset_range: Optional[list[int]] = None  # [min, max] allowed for offset_min
    variables: list[str]


class NotifSettingIn(BaseModel):
    enabled: bool
    title: str = Field(min_length=1, max_length=80)
    body: str = Field(min_length=1, max_length=240)
    offset_min: Optional[int] = None


class NotifTestResult(BaseModel):
    web: int
    native: int
    title: str
    body: str


class NativePushIn(BaseModel):
    platform: Literal["ios", "android"]
    device_token: str = Field(min_length=10, max_length=4096)


class NativePushOut(BaseModel):
    device_token: str = Field(max_length=4096)


# ---------- waitlist ("Avvisami se si libera un posto") ----------
class WaitlistIn(BaseModel):
    dates: list[Annotated[str, Field(pattern=DATE)]] = Field(default_factory=list, max_length=31)
    weekdays: list[Annotated[int, Field(ge=0, le=6)]] = Field(default_factory=list, max_length=7)
    time_from: str = Field(pattern=HHMM)
    time_to: str = Field(pattern=HHMM)
    service_id: Optional[str] = None
    barber_id: Optional[str] = None

    @model_validator(mode="after")
    def _check(self):
        if not self.dates and not self.weekdays:
            raise ValueError("Scegli almeno un giorno")
        if self.time_from >= self.time_to:
            raise ValueError("L'orario 'da' deve essere prima di 'a'")
        return self


class WaitlistItem(WaitlistIn):
    id: str
    service_name: Optional[str] = None
    barber_name: Optional[str] = None
    notified_count: int = 0
    created_at: datetime


class RescheduleIn(BaseModel):
    barber_id: str
    date: str = Field(pattern=DATE)
    start: str = Field(pattern=HHMM)


# ---------- ferie, chiusure e pause ----------
class ClosureIn(BaseModel):
    barber_id: Optional[str] = None  # None = tutta la barberia
    date_from: str = Field(pattern=DATE)
    date_to: str = Field(pattern=DATE)
    start: Optional[str] = Field(default=None, pattern=HHMM)  # None = giorno intero
    end: Optional[str] = Field(default=None, pattern=HHMM)
    reason: str = Field(default="", max_length=60)

    @model_validator(mode="after")
    def _check(self):
        if self.date_from > self.date_to:
            raise ValueError("La data di fine deve essere uguale o successiva all'inizio")
        if (self.start is None) != (self.end is None):
            raise ValueError("Indica sia l'ora di inizio che di fine, oppure nessuna per il giorno intero")
        if self.start and self.end and self.start >= self.end:
            raise ValueError("L'ora di inizio deve essere prima della fine")
        return self


class Closure(ClosureIn):
    id: str
    barber_name: Optional[str] = None
    conflicts: list[Appointment] = Field(default_factory=list)  # appuntamenti già presi nel periodo bloccato
