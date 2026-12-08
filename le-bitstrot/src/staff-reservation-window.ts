type ReservationTiming = { status: string; created_at: string; hold_until: string; ends_at: string };

export function reservationStatus(row: ReservationTiming, now: number): string {
  return row.status === 'pending' && Date.parse(row.hold_until) <= now ? 'expired' : row.status;
}

export function staysOnPanel(row: ReservationTiming, now: number): boolean {
  const status = reservationStatus(row, now);
  return !['declined', 'expired'].includes(status) || now < Date.parse(row.created_at) + 86400000;
}

export function countsOnPanel(row: ReservationTiming, now: number): boolean {
  return staysOnPanel(row, now) && (row.status !== 'approved' || now < Date.parse(row.ends_at));
}
