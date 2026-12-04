export interface ScheduledSlot {
  value: string
  label: string
}

const berlinCalendarFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function partsAtBerlinTime(value: Date): Record<string, number> {
  return Object.fromEntries(berlinCalendarFormatter.formatToParts(value)
    .filter(part => part.type !== 'literal')
    .map(part => [part.type, Number(part.value)]))
}

function berlinWallTimeToDate(year: number, month: number, day: number, hour: number, minute: number): Date {
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute)
  let instant = new Date(targetUtc)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = partsAtBerlinTime(instant)
    const berlinAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const roundedInstant = Math.floor(instant.getTime() / 1000) * 1000
    instant = new Date(targetUtc - (berlinAsUtc - roundedInstant))
  }
  return instant
}

export function getBerlinCalendarDate(value = new Date()): string {
  const parts = partsAtBerlinTime(value)
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

export function getBerlinDayRange(calendarDate: string): { start: string; end: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(calendarDate)) throw new Error('Ungültiges Kalenderdatum.')
  const [year, month, day] = calendarDate.split('-').map(Number)
  const parsedDate = new Date(Date.UTC(year, month - 1, day))
  if (parsedDate.toISOString().slice(0, 10) !== calendarDate) throw new Error('Ungültiges Kalenderdatum.')
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1))
  const start = berlinWallTimeToDate(year, month, day, 0, 0)
  const end = berlinWallTimeToDate(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, nextDate.getUTCDate(), 0, 0)
  return { start: start.toISOString(), end: end.toISOString() }
}

export function getScheduledSlots(now = new Date(), daysAhead = 7): ScheduledSlot[] {
  const slots: ScheduledSlot[] = []
  const earliest = now.getTime() + 45 * 60 * 1000
  const horizon = now.getTime() + daysAhead * 24 * 60 * 60 * 1000
  const berlinNow = partsAtBerlinTime(now)

  for (let dayOffset = 0; dayOffset <= daysAhead; dayOffset += 1) {
    const calendarDay = new Date(Date.UTC(berlinNow.year, berlinNow.month - 1, berlinNow.day + dayOffset))
    for (let minutes = 11 * 60; minutes < 22 * 60; minutes += 15) {
      const candidate = berlinWallTimeToDate(calendarDay.getUTCFullYear(), calendarDay.getUTCMonth() + 1, calendarDay.getUTCDate(), Math.floor(minutes / 60), minutes % 60)
      if (candidate.getTime() < earliest || candidate.getTime() > horizon) continue
      slots.push({
        value: candidate.toISOString(),
        label: `${candidate.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })} · ${candidate.toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })}`,
      })
    }
  }

  return slots
}
