import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Crown, Euro, MapPin, Phone, Receipt, Search, ShoppingBag, Store, Truck,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Order, OrderStatus, STATUS_LABELS } from '../../types'
import { getBerlinCalendarDate, getBerlinDayRange } from '../../lib/scheduling'

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

const statusTone = (status: OrderStatus) =>
  status === 'abgeschlossen' ? 'bg-green-100 text-green-700'
    : status === 'storniert' ? 'bg-red-100 text-red-700'
      : 'bg-amber-100 text-amber-800'

const shiftDate = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}

export default function OrderHistoryTab() {
  const today = getBerlinCalendarDate()
  const [selectedDate, setSelectedDate] = useState(today)
  const [calendarMonth, setCalendarMonth] = useState(today.slice(0, 7))
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [monthCounts, setMonthCounts] = useState<Record<string, number>>({})
  const [monthLoading, setMonthLoading] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const loadOrders = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { start, end } = getBerlinDayRange(selectedDate)
      const pageSize = 500
      const allOrders: Order[] = []
      for (let offset = 0; ; offset += pageSize) {
        const { data, error: queryError } = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .gte('created_at', start)
          .lt('created_at', end)
          .order('created_at', { ascending: false })
          .range(offset, offset + pageSize - 1)
        if (queryError) throw queryError
        const page = (data || []) as Order[]
        allOrders.push(...page)
        if (page.length < pageSize) break
      }
      setOrders(allOrders)
    } catch (loadError) {
      console.error('Fehler beim Laden der Bestellhistorie:', loadError)
      setError('Bestellhistorie konnte nicht geladen werden. Bitte prüfe die Adminrechte und versuche es erneut.')
    } finally {
      setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    void loadOrders()
    const channel = supabase.channel(`order-history-${selectedDate}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { void loadOrders() })
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [loadOrders, selectedDate])

  useEffect(() => {
    const loadMonth = async () => {
      setMonthLoading(true)
      const [year, month] = calendarMonth.split('-').map(Number)
      const firstDay = `${calendarMonth}-01`
      const nextMonth = new Date(Date.UTC(year, month, 1))
      const lastDay = `${String(nextMonth.getUTCFullYear()).padStart(4, '0')}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}-01`
      try {
        const start = getBerlinDayRange(firstDay).start
        const end = getBerlinDayRange(lastDay).start
        const { data, error: monthError } = await supabase
          .from('orders')
          .select('created_at')
          .gte('created_at', start)
          .lt('created_at', end)
        if (!monthError) {
          const counts: Record<string, number> = {}
          for (const row of data || []) {
            const date = getBerlinCalendarDate(new Date(row.created_at))
            counts[date] = (counts[date] || 0) + 1
          }
          setMonthCounts(counts)
        }
      } finally {
        setMonthLoading(false)
      }
    }
    void loadMonth()
  }, [calendarMonth])

  const changeStatus = async (id: string, status: OrderStatus) => {
    const { error: updateError } = await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
    if (updateError) setError('Bestellstatus konnte nicht gespeichert werden.')
    else await loadOrders()
  }

  const goToDate = (date: string) => {
    setSelectedDate(date)
    setCalendarMonth(date.slice(0, 7))
    setExpanded(null)
  }

  const stats = useMemo(() => {
    const revenueOrders = orders.filter(order => order.status !== 'storniert')
    const revenue = revenueOrders.reduce((sum, order) => sum + Number(order.total), 0)
    const completed = orders.filter(order => order.status === 'abgeschlossen').length
    const cancelled = orders.filter(order => order.status === 'storniert').length
    const popular = Array.from(orders.reduce((counts, order) => {
      if (order.status === 'storniert') return counts
      for (const item of order.order_items || []) counts.set(item.pizza_name, (counts.get(item.pizza_name) || 0) + item.quantity)
      return counts
    }, new Map<string, number>()).entries()).sort((a, b) => b[1] - a[1]).slice(0, 5)
    return {
      revenue,
      average: revenueOrders.length ? revenue / revenueOrders.length : 0,
      completed,
      cancelled,
      open: orders.length - completed - cancelled,
      popular,
      delivery: revenueOrders.filter(order => order.type === 'lieferung').length,
      pickup: revenueOrders.filter(order => order.type !== 'lieferung').length,
    }
  }, [orders])

  const normalizedSearch = search.trim().toLocaleLowerCase('de-DE')
  const filteredOrders = orders.filter(order => {
    const matchesText = !normalizedSearch
      || String(order.order_number).includes(normalizedSearch)
      || order.customer_name.toLocaleLowerCase('de-DE').includes(normalizedSearch)
    return matchesText && (statusFilter === 'all' || order.status === statusFilter)
  })

  const [calendarYear, calendarMonthNumber] = calendarMonth.split('-').map(Number)
  const firstCalendarDate = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1))
  const mondayOffset = (firstCalendarDate.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(calendarYear, calendarMonthNumber, 0)).getUTCDate()
  const calendarDays = Array.from({ length: Math.ceil((mondayOffset + daysInMonth) / 7) * 7 }, (_, index) => {
    const dayNumber = index - mondayOffset + 1
    if (dayNumber < 1 || dayNumber > daysInMonth) return null
    return `${calendarMonth}-${String(dayNumber).padStart(2, '0')}`
  })
  const maxCount = Math.max(1, ...Object.values(monthCounts))
  const shiftMonth = (offset: number) => {
    const shifted = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1 + offset, 1))
    setCalendarMonth(`${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  const monthLabel = firstCalendarDate.toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const [sy, sm, sd] = selectedDate.split('-').map(Number)
  const dateLabel = new Date(Date.UTC(sy, sm - 1, sd, 12)).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const isToday = selectedDate === today

  const filters: { id: OrderStatus | 'all'; label: string; count: number }[] = [
    { id: 'all', label: 'Alle', count: orders.length },
    ...Object.entries(STATUS_LABELS)
      .map(([status, label]) => ({ id: status as OrderStatus, label: label as string, count: orders.filter(order => order.status === status).length }))
      .filter(entry => entry.count > 0 || entry.id === statusFilter),
  ]
  const totalForBar = Math.max(1, orders.length)

  return (
    <section className="space-y-5">
      {/* Kopf + Tagesauswahl */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">Archiv</p>
          <h2 className="font-display text-2xl font-bold text-pizza-charcoal sm:text-3xl">Bestellhistorie</h2>
          <p className="mt-1 text-sm capitalize text-gray-500">{dateLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5 lg:flex-none">
            <button type="button" onClick={() => goToDate(shiftDate(selectedDate, -1))} aria-label="Vorheriger Tag" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-gray-100"><ChevronLeft className="h-5 w-5" /></button>
            <input type="date" value={selectedDate} max={today} onChange={event => event.target.value && goToDate(event.target.value)} className="min-w-0 flex-1 bg-transparent px-1 text-center text-sm font-semibold text-pizza-charcoal outline-none" aria-label="Tag wählen" />
            <button type="button" disabled={isToday} onClick={() => goToDate(shiftDate(selectedDate, 1))} aria-label="Nächster Tag" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-gray-100 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
          </div>
          {!isToday && <button type="button" onClick={() => goToDate(today)} className="rounded-xl bg-pizza-charcoal px-4 py-3 text-sm font-semibold text-white">Heute</button>}
          <button type="button" onClick={() => setCalendarOpen(open => !open)} aria-expanded={calendarOpen} aria-label="Kalender" className={`grid h-12 w-12 place-items-center rounded-2xl shadow-sm ring-1 ring-black/5 transition ${calendarOpen ? 'bg-pizza-red text-white' : 'bg-white text-pizza-charcoal'}`}><CalendarDays className="h-5 w-5" /></button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {/* Kalender-Heatmap */}
      {calendarOpen && (
        <div className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => shiftMonth(-1)} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-gray-100" aria-label="Vorheriger Monat"><ChevronLeft className="h-5 w-5" /></button>
            <h3 className="font-display text-lg font-bold capitalize">{monthLabel}</h3>
            <button type="button" onClick={() => shiftMonth(1)} className="grid h-9 w-9 place-items-center rounded-xl hover:bg-gray-100" aria-label="Nächster Monat"><ChevronRight className="h-5 w-5" /></button>
          </div>
          <div className={`transition-opacity ${monthLoading ? 'opacity-40' : ''}`}>
            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-gray-400">
              {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(day => <span key={day}>{day}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((date, index) => {
                if (!date) return <span key={`e-${index}`} />
                const count = monthCounts[date] || 0
                const selected = date === selectedDate
                const alpha = count ? 0.12 + 0.5 * (count / maxCount) : 0
                return (
                  <button
                    type="button"
                    key={date}
                    onClick={() => { goToDate(date); setCalendarOpen(false) }}
                    style={!selected && count ? { backgroundColor: `rgba(200, 40, 30, ${alpha})` } : undefined}
                    className={`flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-semibold transition ${selected ? 'bg-pizza-red text-white shadow-md' : count ? 'text-pizza-charcoal hover:ring-2 hover:ring-pizza-red/40' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'} ${date === today && !selected ? 'ring-2 ring-pizza-charcoal/40' : ''}`}
                  >
                    {Number(date.slice(-2))}
                    {count > 0 && <span className={`text-[10px] font-bold leading-none ${selected ? 'text-white/90' : 'text-pizza-red'}`}>{count}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Kennzahlen */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 rounded-3xl bg-pizza-charcoal p-5 text-white lg:col-span-1">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/60"><Euro className="h-4 w-4" /> Umsatz</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums">{money.format(stats.revenue)}</p>
          <p className="mt-1 text-xs text-white/50">ohne stornierte Bestellungen</p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-400"><ShoppingBag className="h-4 w-4" /> Bestellungen</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-pizza-charcoal">{orders.length}</p>
          <p className="mt-1 text-xs text-gray-500">{stats.pickup} Abholung · {stats.delivery} Lieferung</p>
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-400"><Receipt className="h-4 w-4" /> Ø Bestellwert</p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-pizza-red">{money.format(stats.average)}</p>
        </div>
        <div className="col-span-2 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 lg:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Status</p>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-gray-100">
            <span className="bg-pizza-green" style={{ width: `${(stats.completed / totalForBar) * 100}%` }} />
            <span className="bg-amber-400" style={{ width: `${(stats.open / totalForBar) * 100}%` }} />
            <span className="bg-red-400" style={{ width: `${(stats.cancelled / totalForBar) * 100}%` }} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-pizza-green" />{stats.completed} fertig</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-400" />{stats.open} offen</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-red-400" />{stats.cancelled} storniert</span>
          </p>
        </div>
      </div>

      {/* Bestseller */}
      <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
        <h3 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-pizza-charcoal"><Crown className="h-5 w-5 text-pizza-gold" /> Bestseller des Tages</h3>
        {stats.popular.length ? (
          <ol className="space-y-3">
            {stats.popular.map(([name, count], index) => (
              <li key={name} className="flex items-center gap-3">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${index === 0 ? 'bg-pizza-gold text-white' : 'bg-gray-100 text-gray-500'}`}>{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2 text-sm"><span className="truncate font-semibold text-pizza-charcoal">{name}</span><span className="font-bold tabular-nums text-pizza-red">{count}×</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-pizza-red transition-all duration-700" style={{ width: `${(count / stats.popular[0][1]) * 100}%` }} /></div>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-gray-500">Für diesen Tag liegen keine Produktdaten vor.</p>}
      </div>

      {/* Filter */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
          {filters.map(filter => (
            <button key={filter.id} type="button" onClick={() => setStatusFilter(filter.id)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${statusFilter === filter.id ? 'bg-pizza-charcoal text-white shadow-md' : 'bg-white text-gray-600 ring-1 ring-black/5 hover:text-pizza-charcoal'}`}>
              {filter.label} <span className="opacity-60">{filter.count}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Nummer oder Name" className="input-field pl-10" />
        </div>
      </div>

      {/* Liste */}
      {loading ? (
        <div className="flex justify-center py-12"><div className="h-9 w-9 animate-spin rounded-full border-4 border-pizza-red border-t-transparent" /></div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-12 text-center">
          <Receipt className="mx-auto mb-3 h-10 w-10 text-pizza-cream-dark" />
          <p className="font-display text-lg font-bold text-pizza-charcoal">Keine Bestellungen</p>
          <p className="mt-1 text-sm text-gray-500">Für diesen Tag und Filter gibt es nichts anzuzeigen.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredOrders.map(order => {
            const open = expanded === order.id
            const cancelled = order.status === 'storniert'
            const time = new Date(order.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
            const count = (order.order_items || []).reduce((sum, item) => sum + item.quantity, 0)
            return (
              <li key={order.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                <button type="button" onClick={() => setExpanded(open ? null : order.id)} aria-expanded={open} className="flex w-full items-center gap-3 p-3.5 text-left sm:p-4">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${order.type === 'lieferung' ? 'bg-blue-50 text-blue-600' : 'bg-pizza-cream text-pizza-red'}`}>
                    {order.type === 'lieferung' ? <Truck className="h-5 w-5" /> : <Store className="h-5 w-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-pizza-charcoal">#{order.order_number} · {order.customer_name}</span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                      {time} Uhr · {count} Artikel
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone(order.status)}`}>{STATUS_LABELS[order.status]}</span>
                    </span>
                  </span>
                  <span className={`shrink-0 font-bold tabular-nums ${cancelled ? 'text-gray-400 line-through' : 'text-pizza-charcoal'}`}>{money.format(Number(order.total || 0))}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && (
                  <div className="space-y-3 border-t border-gray-100 bg-gray-50/70 p-4 text-sm">
                    <ul className="space-y-1.5">
                      {(order.order_items || []).map(item => (
                        <li key={item.id} className="flex justify-between gap-3">
                          <span className="text-gray-700"><b>{item.quantity}×</b> {item.pizza_name} <span className="text-gray-400">({item.size})</span>{item.toppings.length ? <span className="text-gray-500"> + {item.toppings.map(topping => topping.name).join(', ')}</span> : null}</span>
                          <span className="shrink-0 tabular-nums text-gray-600">{money.format(Number(item.line_total || 0))}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="space-y-1 border-t border-gray-200 pt-3 text-xs text-gray-600">
                      <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" /> {order.phone}</p>
                      {order.address && <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" /> {order.address}</p>}
                      {order.notes && <p className="italic text-amber-700">Notiz: {order.notes}</p>}
                    </div>
                    <label className="flex items-center gap-3 text-xs font-semibold text-gray-500">Status ändern
                      <select value={order.status} onChange={event => void changeStatus(order.id, event.target.value as OrderStatus)} className="input-field max-w-[12rem] py-2">
                        {Object.entries(STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label as string}</option>)}
                      </select>
                    </label>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}