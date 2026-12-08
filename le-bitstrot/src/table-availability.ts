export type TableStatus = 'available' | 'reserved' | 'occupied' | 'unavailable';
export type TableBooking = { table_id: number; status: string; starts_at: string; ends_at: string; hold_until: string };

export function hasCurrentBooking(id: number, bookings: TableBooking[], now: number): boolean {
  return bookings.some(row => row.table_id === id && Date.parse(row.starts_at) <= now && now < Date.parse(row.ends_at)
    && (row.status === 'approved' || (row.status === 'pending' && now < Date.parse(row.hold_until))));
}

export function tableAvailability(status: TableStatus, booked: boolean): TableStatus {
  return status === 'available' && booked ? 'reserved' : status;
}
