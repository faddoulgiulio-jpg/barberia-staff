from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"
DATE = r"^\d{4}-\d{2}-\d{2}$"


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


class ServiceIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    duration_min: int = Field(ge=5, le=240)
    price: float = Field(ge=0, le=1000)


class TimeRange(BaseModel):
    start: str = Field(pattern=HHMM)
    end: str = Field(pattern=HHMM)


class DayHours(BaseModel):
    weekday: int = Field(ge=0, le=6)  # 0 = lunedì
    ranges: list[TimeRange]


class Hours(BaseModel):
    days: list[DayHours]


class PublicInfo(BaseModel):
    shop_name: str
    today: str
    barbers: list[Barber]
    services: list[Service]
    hours: Hours


class Me(BaseModel):
    user_id: str
    role: str
    email: str
    first_name: str
    last_name: str
    phone: str
    profile_complete: bool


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


class BookingIn(BaseModel):
    service_id: str
    barber_id: str
    date: str = Field(pattern=DATE)
    start: str = Field(pattern=HHMM)
    notes: str = Field(default="", max_length=200)


class StaffBookingIn(BookingIn):
    client_name: str = Field(min_length=1, max_length=80)
    client_phone: str = Field(default="", max_length=20)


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
    status: Literal["confermato", "cancellato"]
    created_at: datetime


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
