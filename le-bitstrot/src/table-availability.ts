export type TableStatus = 'available' | 'reserved' | 'occupied' | 'unavailable';
export type TableBooking = { table_id: number; status: string; starts_at: string; ends_at: string; hold_until: string };

const MAPUTO_OFFSET = 2 * 3600000; // Africa/Maputo is UTC+2 all year (no DST).
const DAY = 86400000;

/** End of the current restaurant day (next local midnight in Maputo), as epoch ms. */
export function serviceDayEnd(now: number): number {
  return (Math.floor((now + MAPUTO_OFFSET) / DAY) + 1) * DAY - MAPUTO_OFFSET;
}

/** Active bookings for this table that start today (Maputo) and have not ended yet. */
export function todaysBookings(id: number, bookings: TableBooking[], now: number): TableBooking[] {
  const dayEnd = serviceDayEnd(now);
  return bookings
    .filter(row => row.table_id === id && Date.parse(row.starts_at) < dayEnd && now < Date.parse(row.ends_at)
      && (row.status === 'approved' || (row.status === 'pending' && now < Date.parse(row.hold_until))))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

/** True from the moment a booking is made until it ends, for any booking scheduled today. */
export function hasCurrentBooking(id: number, bookings: TableBooking[], now: number): boolean {
  return todaysBookings(id, bookings, now).length > 0;
}

export function tableAvailability(status: TableStatus, booked: boolean): TableStatus {
  return status === 'available' && booked ? 'reserved' : status;
}
