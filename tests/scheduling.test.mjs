import assert from 'node:assert/strict'
import test from 'node:test'
import { getBerlinCalendarDate, getBerlinDayRange, getScheduledSlots } from '../src/lib/scheduling.ts'

test('scheduled slots use 15-minute Berlin times within opening hours and lead time', () => {
  const now = new Date('2026-10-11T08:00:00.000Z')
  const slots = getScheduledSlots(now)
  assert.ok(slots.length > 0)
  for (const slot of slots) {
    const time = slot.label.match(/(\d{2}):(\d{2})$/)
    assert.ok(time)
    const hour = Number(time[1])
    const minute = Number(time[2])
    assert.ok(hour >= 11 && hour < 22)
    assert.equal(minute % 15, 0)
    assert.ok(Date.parse(slot.value) >= now.getTime() + 45 * 60 * 1000)
  }
})

test('scheduled slots use Berlin wall time across summer and winter offsets', () => {
  const summerSlots = getScheduledSlots(new Date('2026-07-10T06:00:00.000Z'))
  const winterSlots = getScheduledSlots(new Date('2026-12-10T07:00:00.000Z'))
  assert.ok(summerSlots.some(slot => slot.label.endsWith('11:45')))
  assert.ok(winterSlots.some(slot => slot.label.endsWith('11:45')))
  assert.notEqual(Date.parse(summerSlots[0].value), Date.parse(winterSlots[0].value))
})

test('Berlin daily ranges account for summer time and validate calendar dates', () => {
  const summer = getBerlinDayRange('2026-07-10')
  const winter = getBerlinDayRange('2026-12-10')
  assert.equal(summer.start, '2026-07-09T22:00:00.000Z')
  assert.equal(summer.end, '2026-07-10T22:00:00.000Z')
  assert.equal(winter.start, '2026-12-09T23:00:00.000Z')
  assert.equal(winter.end, '2026-12-10T23:00:00.000Z')
  assert.equal(getBerlinCalendarDate(new Date('2026-07-09T22:30:00.000Z')), '2026-07-10')
  assert.throws(() => getBerlinDayRange('2026-02-30'))
})
