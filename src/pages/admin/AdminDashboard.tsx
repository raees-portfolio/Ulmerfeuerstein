import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { MenuCategory, MenuItem, Order, OrderStatus, Pizza, STATUS_LABELS, STATUS_COLORS, STATUS_FLOW, Topping } from '../../types'
import MenuManagement from './MenuManagement'
import DeliveryManagement from './DeliveryManagement'
import OrderHistoryTab from './OrderHistoryTab'
import LoyaltyManagement from './LoyaltyManagement'
import {
  Flame, LogOut, Bell, BellRing, Clock, Phone, MapPin, Store, Truck,
  CalendarDays, ClipboardList, Edit3, Plus, X, ChevronRight, Check, Award,
  ArrowRight, ChevronDown, Euro, MessageSquare, Receipt, RotateCcw, Search, ShoppingBag,
  Timer, TrendingDown, TrendingUp,
} from 'lucide-react'
import { getBerlinCalendarDate, getBerlinDayRange } from '../../lib/scheduling'

type Tab = 'orders' | 'history' | 'menu' | 'delivery' | 'loyalty'

const ACTIVE_STATUSES: OrderStatus[] = STATUS_FLOW.filter(status => status !== 'abgeschlossen')
const DONE_STATUSES: OrderStatus[] = ['abgeschlossen', 'storniert']
const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

/** Lädt alle offenen Bestellungen (egal von wann) + alle Bestellungen von heute. */
async function fetchDashboardOrders(): Promise<Order[]> {
  const { start, end } = getBerlinDayRange(getBerlinCalendarDate())
  const [activeResult, todayResult] = await Promise.all([
    supabase.from('orders').select('*, order_items(*)').in('status', ACTIVE_STATUSES).order('created_at', { ascending: false }).limit(200),
    supabase.from('orders').select('*, order_items(*)').gte('created_at', start).lt('created_at', end).order('created_at', { ascending: false }).limit(500),
  ])
  if (activeResult.error) throw activeResult.error
  if (todayResult.error) throw todayResult.error
  const merged = new Map<string, Order>()
  for (const order of [...(activeResult.data || []), ...(todayResult.data || [])] as Order[]) merged.set(order.id, order)
  return [...merged.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}

const itemsSum = (order: Order) => (order.order_items || []).reduce((sum, item) => sum + Number(item.line_total || 0), 0)

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('orders')
  const [orders, setOrders] = useState<Order[]>([])
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([])
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [toppings, setToppings] = useState<Topping[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [statusError, setStatusError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [newOrderCount, setNewOrderCount] = useState(0)
  const [soundOn, setSoundOn] = useState(true)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const initializedRef = useRef(false)
  const soundOnRef = useRef(true)
  const seenOrderIdsRef = useRef(new Set<string>())

  useEffect(() => { soundOnRef.current = soundOn }, [soundOn])

  const playBell = () => {
    if (!soundOnRef.current) return
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }
      const ctx = audioCtxRef.current
      const now = ctx.currentTime

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now + start)
        gain.gain.setValueAtTime(0, now + start)
        gain.gain.linearRampToValueAtTime(0.4, now + start + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + start)
        osc.stop(now + start + duration)
      }

      playTone(880, 0, 0.5)
      playTone(660, 0.25, 0.5)
      playTone(880, 0.5, 0.5)
    } catch {
      // audio not available
    }
  }

  // Load initial orders
  useEffect(() => {
    async function load() {
      const [ordersResult, categoriesResult, itemsResult, toppingsResult] = await Promise.all([
        fetchDashboardOrders().then(data => ({ data, error: null }), error => ({ data: [] as Order[], error })),
        supabase.from('menu_categories').select('*').order('sort_order'),
        supabase.from('menu_items').select('*, menu_categories(name, slug), menu_item_variants(*)').order('sort_order'),
        supabase.from('toppings').select('*').order('sort_order'),
      ])
      const dataError = ordersResult.error || categoriesResult.error || itemsResult.error || toppingsResult.error
      if (dataError) {
        setLoadError('Dashboarddaten konnten nicht vollständig geladen werden. Bitte prüfe die Adminrechte und Datenbankmigrationen.')
      } else {
        const loadedOrders = ordersResult.data
        loadedOrders.forEach(order => seenOrderIdsRef.current.add(order.id))
        setOrders(loadedOrders)
        setMenuCategories((categoriesResult.data || []) as MenuCategory[])
        setMenuItems((itemsResult.data || []) as MenuItem[])
        setToppings((toppingsResult.data || []) as Topping[])
      }
      setLoading(false)
    }
    void load()
  }, [])

  const reloadMenu = async () => {
    const [categoriesResult, itemsResult, toppingsResult] = await Promise.all([
      supabase.from('menu_categories').select('*').order('sort_order'),
      supabase.from('menu_items').select('*, menu_categories(name, slug), menu_item_variants(*)').order('sort_order'),
      supabase.from('toppings').select('*').order('sort_order'),
    ])
    if (categoriesResult.error || itemsResult.error || toppingsResult.error) {
      setLoadError('Speisekarte konnte nicht aktualisiert werden.')
      return
    }
    setLoadError('')
    setMenuCategories((categoriesResult.data || []) as MenuCategory[])
    setMenuItems((itemsResult.data || []) as MenuItem[])
    setToppings((toppingsResult.data || []) as Topping[])
  }

  // Realtime subscription for new orders
  useEffect(() => {
    const syncRecentOrders = async () => {
      let fetchedOrders: Order[]
      try {
        fetchedOrders = await fetchDashboardOrders()
      } catch {
        setRealtimeError('Bestellungen konnten nach der Live-Verbindung nicht synchronisiert werden.')
        return
      }
      fetchedOrders.forEach(order => seenOrderIdsRef.current.add(order.id))
      setOrders(fetchedOrders)
    }

    const channel = supabase
      .channel('orders-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' },
        async (payload) => {
          const newOrder = payload.new as Order
          // Fetch order items for the new order
          const { data: items } = await supabase
            .from('order_items')
            .select('*')
            .eq('order_id', newOrder.id)
          const fullOrder = { ...newOrder, order_items: items || [] } as Order
          const isNewOrder = !seenOrderIdsRef.current.has(fullOrder.id)
          seenOrderIdsRef.current.add(fullOrder.id)

          setOrders(prev => prev.some(order => order.id === fullOrder.id)
            ? prev.map(order => order.id === fullOrder.id ? { ...order, ...fullOrder } : order)
            : [fullOrder, ...prev])

          if (initializedRef.current && isNewOrder) {
            setNewOrderCount(prev => prev + 1)
            playBell()
          }
        }
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const updated = payload.new as Order
          setOrders(prev => prev.map(o => {
            if (o.id === updated.id) {
              return { ...o, ...updated, order_items: o.order_items }
            }
            return o
          }))
        }
      )
      .subscribe(status => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeError('Live-Bestellupdates sind vorübergehend nicht verfügbar.')
        } else if (status === 'SUBSCRIBED') {
          setRealtimeError('')
          void syncRecentOrders()
        }
      })

    const initializationTimer = window.setTimeout(() => { initializedRef.current = true }, 2000)

    return () => {
      window.clearTimeout(initializationTimer)
      void supabase.removeChannel(channel)
    }
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/admin')
  }

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    const previous = orders.find(order => order.id === orderId)
    if (!previous) return
    setStatusError('')
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o))
    const { error } = await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', orderId)
    if (error) {
      setOrders(prev => prev.map(order => order.id === orderId ? previous : order))
      setStatusError('Bestellstatus konnte nicht gespeichert werden. Bitte erneut versuchen.')
    }
  }

  const handleClearNewOrderBadge = () => setNewOrderCount(0)

  const activeOrders = orders.filter(o => !DONE_STATUSES.includes(o.status))

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-pizza-cream">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-pizza-red border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pizza-cream">
      {/* Top bar */}
      <div className="bg-pizza-charcoal text-white sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-pizza-red rounded-full flex items-center justify-center">
              <Flame className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-sm sm:text-base block leading-none">Ulmer Feuerstein</span>
              <span className="text-xs text-gray-400">Admin Dashboard</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setSoundOn(!soundOn)}
              className="relative p-2 rounded-lg hover:bg-white/10 transition-colors"
              title={soundOn ? 'Ton an' : 'Ton aus'}
            >
              {soundOn ? <BellRing className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
              {newOrderCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-pizza-red text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center animate-bounce-in">
                  {newOrderCount}
                </span>
              )}
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-sm bg-white/10 hover:bg-white/20 px-3 py-2 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" /> <span className="hidden sm:inline">Abmelden</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto">
          <button
            onClick={() => { setTab('orders'); handleClearNewOrderBadge() }}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 ${
              tab === 'orders' ? 'border-pizza-red text-white' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <ClipboardList className="w-4 h-4" /> Bestellungen
            {activeOrders.length > 0 && (
              <span className="bg-pizza-red text-white text-xs font-bold px-2 py-0.5 rounded-full">{activeOrders.length}</span>
            )}
          </button>
          <button
            onClick={() => setTab('menu')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 ${
              tab === 'menu' ? 'border-pizza-red text-white' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Edit3 className="w-4 h-4" /> Speisekarte
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              tab === 'history' ? 'border-pizza-red text-white' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <CalendarDays className="w-4 h-4" /> Bestellhistorie
          </button>
          <button
            onClick={() => setTab('loyalty')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              tab === 'loyalty' ? 'border-pizza-red text-white' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Award className="w-4 h-4" /> Stempelkarte
          </button>
          <button
            onClick={() => setTab('delivery')}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              tab === 'delivery' ? 'border-pizza-red text-white' : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <MapPin className="w-4 h-4" /> Liefergebiete
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {loadError && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{loadError}</p>}
        {statusError && <p role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{statusError}</p>}
        {realtimeError && <p role="status" className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{realtimeError}</p>}
        {tab === 'orders' ? (
          <LiveOrdersBoard
            orders={orders}
            onStatusChange={handleStatusChange}
            onOpenHistory={() => setTab('history')}
          />
        ) : tab === 'history' ? (
          <OrderHistoryTab />
        ) : tab === 'loyalty' ? (
          <LoyaltyManagement />
        ) : tab === 'menu' ? (
          <MenuManagement categories={menuCategories} items={menuItems} toppings={toppings} onReload={reloadMenu} />
        ) : <DeliveryManagement />}
      </div>
    </div>
  )
}

// ─── Live-Board (Tab „Bestellungen“) ───────────────────────

const COLUMN_STYLE: Record<string, { dot: string; head: string; label: string }> = {
  neu: { dot: 'bg-blue-500', head: 'text-blue-700', label: 'Neu' },
  in_zubereitung: { dot: 'bg-amber-500', head: 'text-amber-700', label: 'In Zubereitung' },
  im_ofen: { dot: 'bg-orange-500', head: 'text-orange-700', label: 'Im Ofen' },
  unterwegs: { dot: 'bg-purple-500', head: 'text-purple-700', label: 'Unterwegs / Abholbereit' },
}

const addDays = (isoDate: string, days: number) => {
  const [year, month, day] = isoDate.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}

const stepLabel = (order: Order, status: OrderStatus) => {
  if (status === 'unterwegs') return order.type === 'abholung' ? 'Abholbereit' : 'Unterwegs'
  if (status === 'abgeschlossen') return order.type === 'abholung' ? 'Abgeholt' : 'Zugestellt'
  return STATUS_LABELS[status]
}

interface LiveOrdersBoardProps {
  orders: Order[]
  onStatusChange: (id: string, status: OrderStatus) => void
  onOpenHistory: () => void
}

function LiveOrdersBoard({ orders, onStatusChange, onOpenHistory }: LiveOrdersBoardProps) {
  const [now, setNow] = useState(() => Date.now())
  const [mobileColumn, setMobileColumn] = useState<OrderStatus>('neu')
  const [doneOpen, setDoneOpen] = useState(false)
  const [doneSearch, setDoneSearch] = useState('')
  const [yesterday, setYesterday] = useState<{ revenue: number; count: number } | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const today = getBerlinCalendarDate(new Date(now))
  const { start, end } = getBerlinDayRange(today)
  const startMs = Date.parse(start)
  const endMs = Date.parse(end)

  // Vergleichswert: gestern
  useEffect(() => {
    let cancelled = false
    const range = getBerlinDayRange(addDays(today, -1))
    void supabase.from('orders').select('total, status').gte('created_at', range.start).lt('created_at', range.end)
      .then(({ data, error }) => {
        if (cancelled || error) return
        const valid = (data || []).filter(row => row.status !== 'storniert')
        setYesterday({ revenue: valid.reduce((sum, row) => sum + Number(row.total || 0), 0), count: valid.length })
      })
    return () => { cancelled = true }
  }, [today])

  const todays = orders.filter(order => {
    const time = Date.parse(order.created_at)
    return time >= startMs && time < endMs
  })
  const active = orders
    .filter(order => ACTIVE_STATUSES.includes(order.status))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) // älteste zuerst
  const revenueOrders = todays.filter(order => order.status !== 'storniert')
  const revenue = revenueOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)
  const average = revenueOrders.length ? revenue / revenueOrders.length : 0
  const newCount = active.filter(order => order.status === 'neu').length

  const normalizedSearch = doneSearch.trim().toLocaleLowerCase('de-DE')
  const done = todays
    .filter(order => DONE_STATUSES.includes(order.status))
    .filter(order => !normalizedSearch
      || String(order.order_number).includes(normalizedSearch)
      || order.customer_name.toLocaleLowerCase('de-DE').includes(normalizedSearch)
      || (order.phone || '').replace(/\s/g, '').includes(normalizedSearch.replace(/\s/g, '')))

  const trend = (current: number, previous: number | undefined) => {
    if (previous === undefined) return null
    if (previous === 0) return current > 0 ? { up: true, text: 'neu heute' } : null
    const percent = Math.round(((current - previous) / previous) * 100)
    return { up: percent >= 0, text: `${percent >= 0 ? '+' : ''}${percent} % ggü. gestern` }
  }

  const dayLabel = new Date(now).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })

  return (
    <div className="space-y-6">
      {/* Kopf */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">Heute</p>
          <h2 className="font-display text-2xl font-bold capitalize text-pizza-charcoal sm:text-3xl">{dayLabel}</h2>
        </div>
        <button type="button" onClick={onOpenHistory} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-pizza-red hover:underline sm:self-auto">
          <CalendarDays className="h-4 w-4" /> Andere Tage ansehen <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Kennzahlen */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiTile icon={Euro} label="Umsatz heute" value={money.format(revenue)} trend={trend(revenue, yesterday?.revenue)} sub={yesterday ? `Gestern: ${money.format(yesterday.revenue)}` : undefined} />
        <KpiTile icon={Receipt} label="Bestellungen heute" value={String(revenueOrders.length)} trend={trend(revenueOrders.length, yesterday?.count)} sub={yesterday ? `Gestern: ${yesterday.count}` : undefined} />
        <KpiTile icon={ShoppingBag} label="Ø Bestellwert" value={money.format(average)} sub="ohne Stornierungen" />
        <KpiTile icon={Timer} label="Offen jetzt" value={String(active.length)} sub={newCount ? `${newCount} davon neu` : 'Alles im Griff'} highlight={newCount > 0} />
      </div>

      {/* Spalten-Auswahl (Handy/Tablet) */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
        {ACTIVE_STATUSES.map(status => {
          const count = active.filter(order => order.status === status).length
          const selected = mobileColumn === status
          return (
            <button
              key={status}
              type="button"
              onClick={() => setMobileColumn(status)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${selected ? 'bg-pizza-charcoal text-white shadow-md' : 'bg-white text-gray-600 ring-1 ring-black/5'}`}
            >
              <span className={`h-2 w-2 rounded-full ${COLUMN_STYLE[status].dot}`} />
              {STATUS_LABELS[status]}
              <span className={`rounded-full px-1.5 text-xs ${selected ? 'bg-white/20' : 'bg-gray-100'}`}>{count}</span>
            </button>
          )
        })}
      </div>

      {/* Board */}
      {active.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-14 text-center">
          <ClipboardList className="mx-auto mb-3 h-12 w-12 text-pizza-cream-dark" />
          <p className="font-display text-xl font-bold text-pizza-charcoal">Keine offenen Bestellungen</p>
          <p className="mt-1 text-sm text-gray-500">Neue Bestellungen erscheinen hier automatisch – mit Ton.</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          {ACTIVE_STATUSES.map(status => {
            const columnOrders = active.filter(order => order.status === status)
            return (
              <section key={status} className={`${mobileColumn === status ? 'block' : 'hidden'} min-w-0 lg:block`}>
                <header className="mb-3 hidden items-center justify-between px-1 lg:flex">
                  <h3 className={`flex items-center gap-2 text-sm font-bold uppercase tracking-wider ${COLUMN_STYLE[status].head}`}>
                    <span className={`h-2.5 w-2.5 rounded-full ${COLUMN_STYLE[status].dot} ${status === 'neu' && columnOrders.length ? 'animate-pulse' : ''}`} />
                    {COLUMN_STYLE[status].label}
                  </h3>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-600 ring-1 ring-black/5">{columnOrders.length}</span>
                </header>
                <div className="space-y-3 lg:min-h-[12rem] lg:rounded-3xl lg:bg-black/[0.03] lg:p-2.5">
                  {columnOrders.length ? columnOrders.map(order => (
                    <KitchenCard key={order.id} order={order} now={now} onStatusChange={onStatusChange} />
                  )) : (
                    <p className="rounded-2xl border-2 border-dashed border-black/10 px-4 py-8 text-center text-sm text-gray-400">Keine Bestellungen</p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* Heute erledigt */}
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
        <button type="button" onClick={() => setDoneOpen(open => !open)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
          <span>
            <span className="block font-display text-lg font-bold text-pizza-charcoal">Heute erledigt</span>
            <span className="text-xs text-gray-500">
              {todays.filter(order => order.status === 'abgeschlossen').length} abgeschlossen · {todays.filter(order => order.status === 'storniert').length} storniert
            </span>
          </span>
          <ChevronDown className={`h-5 w-5 text-gray-400 transition-transform duration-300 ${doneOpen ? 'rotate-180' : ''}`} />
        </button>
        {doneOpen && (
          <div className="border-t border-gray-100 px-3 pb-3 sm:px-5 sm:pb-5">
            <div className="relative my-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={doneSearch} onChange={event => setDoneSearch(event.target.value)} placeholder="Nummer, Name oder Telefon suchen" className="input-field pl-10" />
            </div>
            {done.length ? (
              <ul className="divide-y divide-gray-100">
                {done.map(order => <DoneRow key={order.id} order={order} />)}
              </ul>
            ) : <p className="py-6 text-center text-sm text-gray-400">Keine erledigten Bestellungen{normalizedSearch ? ' für diese Suche' : ' heute'}.</p>}
          </div>
        )}
      </section>
    </div>
  )
}

function KpiTile({ icon: Icon, label, value, sub, trend, highlight = false }: {
  icon: typeof Euro
  label: string
  value: string
  sub?: string
  trend?: { up: boolean; text: string } | null
  highlight?: boolean
}) {
  return (
    <div className={`rounded-3xl p-4 shadow-sm ring-1 sm:p-5 ${highlight ? 'bg-pizza-red text-white ring-pizza-red' : 'bg-white ring-black/5'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${highlight ? 'text-white/80' : 'text-gray-500'}`}>{label}</span>
        <span className={`grid h-8 w-8 place-items-center rounded-xl ${highlight ? 'bg-white/20' : 'bg-pizza-red/10 text-pizza-red'}`}><Icon className="h-4 w-4" /></span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      {trend && (
        <p className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${highlight ? 'text-white' : trend.up ? 'text-green-600' : 'text-red-600'}`}>
          {trend.up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{trend.text}
        </p>
      )}
      {sub && <p className={`mt-0.5 text-xs ${highlight ? 'text-white/75' : 'text-gray-400'}`}>{sub}</p>}
    </div>
  )
}

function KitchenCard({ order, now, onStatusChange }: { order: Order; now: number; onStatusChange: (id: string, status: OrderStatus) => void }) {
  const index = STATUS_FLOW.indexOf(order.status)
  const next = STATUS_FLOW[index + 1]
  const previous = index > 0 ? STATUS_FLOW[index - 1] : null
  const minutes = Math.max(0, Math.floor((now - Date.parse(order.created_at)) / 60_000))
  const urgent = (order.status === 'neu' && minutes >= 5) || minutes >= 45
  const subtotal = itemsSum(order)
  const discount = subtotal - Number(order.total || 0)
  const waiting = minutes < 60 ? `${minutes} Min.` : `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.`

  return (
    <article className={`rounded-2xl bg-white p-4 shadow-sm ring-1 transition ${urgent ? 'ring-2 ring-red-400' : order.status === 'neu' ? 'ring-2 ring-blue-300' : 'ring-black/5'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-display text-xl font-bold text-pizza-charcoal">#{order.order_number}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
              {order.type === 'lieferung' ? <><Truck className="h-3 w-3" /> Lieferung</> : <><Store className="h-3 w-3" /> Abholung</>}
            </span>
          </div>
          <p className="mt-1 truncate text-sm font-semibold text-pizza-charcoal">{order.customer_name}</p>
          <a href={`tel:${(order.phone || '').replace(/\s/g, '')}`} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-pizza-red"><Phone className="h-3 w-3" /> {order.phone}</a>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${urgent ? 'animate-pulse bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`} title={new Date(order.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}>
          <Clock className="h-3 w-3" /> {waiting}
        </span>
      </div>

      {order.delivery_time && (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-800">
          <CalendarDays className="h-3.5 w-3.5" /> Wunschzeit {new Date(order.delivery_time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })} Uhr
        </p>
      )}

      <ul className="mt-3 space-y-1.5 border-t border-dashed border-gray-200 pt-3">
        {(order.order_items || []).map(item => (
          <li key={item.id} className="text-sm leading-snug">
            <span className="font-bold text-pizza-red">{item.quantity}×</span>{' '}
            <span className="font-semibold text-pizza-charcoal">{item.pizza_name}</span>
            <span className="text-gray-500"> · {item.size}</span>
            {item.toppings.length > 0 && <span className="block pl-5 text-xs text-pizza-green">+ {item.toppings.map(topping => topping.name).join(', ')}</span>}
          </li>
        ))}
      </ul>

      {(order.notes || order.delivery_instructions) && (
        <div className="mt-3 space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {order.notes && <p className="flex gap-1.5"><MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span><strong>Notiz:</strong> {order.notes}</span></p>}
          {order.delivery_instructions && <p className="flex gap-1.5"><MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span><strong>Lieferhinweis:</strong> {order.delivery_instructions}</span></p>}
        </div>
      )}
      {order.address && (
        <a href={`https://maps.google.com/?q=${encodeURIComponent(order.address)}`} target="_blank" rel="noreferrer" className="mt-2 flex items-start gap-1.5 text-xs text-gray-600 hover:text-pizza-red">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {order.address}
        </a>
      )}

      <div className="mt-3 flex items-baseline justify-between border-t border-gray-100 pt-3">
        <span className="text-xs text-gray-400">{discount > 0.004 ? `inkl. Rabatt −${money.format(discount)}` : 'Barzahlung'}</span>
        <span className="font-display text-lg font-bold tabular-nums text-pizza-charcoal">{money.format(Number(order.total || 0))}</span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        {previous && (
          <button type="button" onClick={() => onStatusChange(order.id, previous)} title={`Zurück zu „${stepLabel(order, previous)}“`} aria-label="Einen Schritt zurück" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-gray-200 text-gray-500 transition hover:border-gray-300 hover:text-pizza-charcoal">
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        {next && (
          <button type="button" onClick={() => onStatusChange(order.id, next)} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-pizza-red px-3 text-sm font-bold text-white shadow-md shadow-pizza-red/20 transition hover:bg-pizza-red-dark active:scale-[0.98]">
            {next === 'abgeschlossen' ? <Check className="h-4 w-4 shrink-0" /> : <ArrowRight className="h-4 w-4 shrink-0" />}
            <span className="truncate">{stepLabel(order, next)}</span>
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => { if (window.confirm(`Bestellung #${order.order_number} wirklich stornieren?`)) onStatusChange(order.id, 'storniert') }}
        className="mt-2 w-full rounded-lg py-1.5 text-xs font-semibold text-gray-400 transition hover:bg-red-50 hover:text-red-600"
      >
        Stornieren
      </button>
    </article>
  )
}

function DoneRow({ order }: { order: Order }) {
  const [open, setOpen] = useState(false)
  const time = new Date(order.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  const cancelled = order.status === 'storniert'
  return (
    <li>
      <button type="button" onClick={() => setOpen(value => !value)} className="flex w-full items-center gap-3 py-3 text-left">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${cancelled ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
          {cancelled ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-pizza-charcoal">#{order.order_number} · {order.customer_name}</span>
          <span className="text-xs text-gray-500">{time} Uhr · {order.type === 'lieferung' ? 'Lieferung' : 'Abholung'} · {(order.order_items || []).reduce((sum, item) => sum + item.quantity, 0)} Artikel</span>
        </span>
        <span className={`shrink-0 text-sm font-bold tabular-nums ${cancelled ? 'text-gray-400 line-through' : 'text-pizza-charcoal'}`}>{money.format(Number(order.total || 0))}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mb-3 ml-12 space-y-1 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
          {(order.order_items || []).map(item => (
            <p key={item.id} className="flex justify-between gap-3">
              <span>{item.quantity}× {item.pizza_name} ({item.size}){item.toppings.length ? ` + ${item.toppings.map(topping => topping.name).join(', ')}` : ''}</span>
              <span className="shrink-0 tabular-nums">{money.format(Number(item.line_total || 0))}</span>
            </p>
          ))}
          <p className="flex items-center gap-1 pt-1"><Phone className="h-3 w-3" /> {order.phone}</p>
          {order.address && <p className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {order.address}</p>}
          {order.notes && <p className="italic text-amber-700">Notiz: {order.notes}</p>}
        </div>
      )}
    </li>
  )
}

// ─── Orders Tab ───────────────────────────────────────────

interface OrdersTabProps {
  activeOrders: Order[]
  completedOrders: Order[]
  onStatusChange: (id: string, status: OrderStatus) => void
}

function OrdersTab({ activeOrders, completedOrders, onStatusChange }: OrdersTabProps) {
  const [expanded, setExpanded] = useState<string | null>(null)

  if (activeOrders.length === 0 && completedOrders.length === 0) {
    return (
      <div className="text-center py-20">
        <ClipboardList className="w-16 h-16 text-pizza-cream-dark mx-auto mb-4" />
        <p className="text-gray-500 text-lg">Noch keine Bestellungen eingegangen.</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {activeOrders.length > 0 && (
        <div>
          <h2 className="font-display font-bold text-xl mb-4 flex items-center gap-2">
            <span className="w-2 h-2 bg-pizza-red rounded-full animate-pulse" />
            Aktive Bestellungen ({activeOrders.length})
          </h2>
          <div className="grid gap-4">
            {activeOrders.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onStatusChange={onStatusChange}
                expanded={expanded === order.id}
                onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
              />
            ))}
          </div>
        </div>
      )}

      {completedOrders.length > 0 && (
        <div>
          <h2 className="font-display font-bold text-xl mb-4 text-gray-500">
            Abgeschlossen / Storniert ({completedOrders.length})
          </h2>
          <div className="grid gap-4">
            {completedOrders.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onStatusChange={onStatusChange}
                expanded={expanded === order.id}
                onToggle={() => setExpanded(expanded === order.id ? null : order.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

interface OrderCardProps {
  order: Order
  onStatusChange: (id: string, status: OrderStatus) => void
  expanded: boolean
  onToggle: () => void
}

function OrderCard({ order, onStatusChange, expanded, onToggle }: OrderCardProps) {
  const date = new Date(order.created_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
  const currentStepIndex = STATUS_FLOW.indexOf(order.status)

  return (
    <div className={`card ${order.status === 'neu' ? 'ring-2 ring-pizza-red/30' : ''}`}>
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-lg">#{order.order_number}</span>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${STATUS_COLORS[order.status]}`}>
                {STATUS_LABELS[order.status]}
              </span>
              {order.type === 'lieferung' ? (
                <span className="flex items-center gap-1 text-xs text-gray-500"><Truck className="w-3.5 h-3.5" /> Lieferung</span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-gray-500"><Store className="w-3.5 h-3.5" /> Abholung</span>
              )}
              <span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {date}</span>
            </div>
            <p className="font-semibold text-sm mt-1.5">{order.customer_name}</p>
            <p className="text-xs text-gray-500 flex items-center gap-1"><Phone className="w-3 h-3" /> {order.phone}</p>
            {order.address && (
              <p className="text-xs text-gray-500 flex items-center gap-1"><MapPin className="w-3 h-3" /> {order.address}</p>
            )}
          </div>
          <div className="text-right flex-shrink-0">
            <p className="font-bold text-pizza-red text-lg">{Number(order.total || 0).toFixed(2).replace('.', ',')}€</p>
            <p className="text-xs text-gray-400">{order.order_items?.length || 0} Artikel</p>
            {itemsSum(order) - Number(order.total || 0) > 0.004 && (
              <p className="text-xs text-pizza-green">inkl. Rabatt −{(itemsSum(order) - Number(order.total || 0)).toFixed(2).replace('.', ',')}€</p>
            )}
          </div>
        </div>

        {/* Quick items preview */}
        {!expanded && order.order_items && (
          <div className="mt-3 flex flex-wrap gap-2">
            {order.order_items.map((item, i) => (
              <span key={i} className="text-xs bg-pizza-cream-dark/30 rounded-lg px-2.5 py-1">
                {item.quantity}× {item.pizza_name} ({item.size})
              </span>
            ))}
          </div>
        )}

        {order.notes && !expanded && (
          <p className="text-xs text-amber-600 mt-2 italic">Notiz: {order.notes}</p>
        )}

        {/* Status controls */}
        {order.status !== 'storniert' && order.status !== 'abgeschlossen' && (
          <div className="mt-4 flex flex-wrap gap-2">
            {STATUS_FLOW.map((status, idx) => (
              <button
                key={status}
                onClick={() => onStatusChange(order.id, status)}
                className={`text-xs font-semibold px-3 py-2 rounded-lg border transition-all ${
                  order.status === status
                    ? STATUS_COLORS[status] + ' ring-2 ring-offset-1 ring-current'
                    : idx === currentStepIndex + 1
                    ? 'bg-pizza-red text-white border-pizza-red hover:bg-pizza-red-dark'
                    : 'bg-white border-pizza-cream-dark text-gray-500 hover:border-pizza-red/50'
                }`}
              >
                {STATUS_LABELS[status]}
                {idx === currentStepIndex + 1 && <ChevronRight className="w-3 h-3 inline ml-1" />}
              </button>
            ))}
            <button
              onClick={() => onStatusChange(order.id, 'storniert')}
              className="text-xs font-semibold px-3 py-2 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 transition-all ml-auto"
            >
              Stornieren
            </button>
          </div>
        )}

        {/* Expand toggle */}
        <button
          onClick={onToggle}
          className="text-xs text-gray-400 hover:text-pizza-red mt-3 transition-colors"
        >
          {expanded ? 'Weniger anzeigen' : 'Details anzeigen'}
        </button>

        {expanded && order.order_items && (
          <div className="mt-3 space-y-2 pt-3 border-t border-pizza-cream-dark/30 animate-fade-in">
            {order.order_items.map(item => (
              <div key={item.id} className="flex gap-3 items-start">
                <img
                  src={item.pizza_image_url || ''}
                  alt={item.pizza_name}
                  className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1">
                  <p className="text-sm font-semibold">{item.quantity}× {item.pizza_name} ({item.size})</p>
                  {item.toppings.length > 0 && (
                    <p className="text-xs text-pizza-green">+ {item.toppings.map(t => t.name).join(', ')}</p>
                  )}
                  <p className="text-xs text-gray-400">
                    Grundpreis {item.unit_price.toFixed(2).replace('.', ',')}€
                    {item.toppings.length > 0 && ` + Beläge ${(item.toppings.reduce((s, t) => s + t.price, 0) * item.quantity).toFixed(2).replace('.', ',')}€`}
                  </p>
                </div>
                <span className="font-bold text-sm">{item.line_total.toFixed(2).replace('.', ',')}€</span>
              </div>
            ))}
            {order.notes && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                <p className="text-xs text-amber-700"><strong>Notiz:</strong> {order.notes}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Preiswerte können aus Supabase als Zahl, String, null oder undefined zurückkommen.
function formatPizzaPrice(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Preis fehlt'
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) return 'Preis fehlt'
  return `${numericValue.toFixed(2).replace('.', ',')}€`
}

// ─── Menu Management Tab ──────────────────────────────────

interface MenuTabProps {
  pizzas: Pizza[]
  setPizzas: (pizzas: Pizza[]) => void
}

function MenuTab({ pizzas, setPizzas }: MenuTabProps) {
  const [editing, setEditing] = useState<Pizza | null>(null)
  const [creating, setCreating] = useState(false)

  const handleSave = (updated: Pizza) => {
    if (creating) {
      setPizzas([...pizzas, updated])
    } else {
      setPizzas(pizzas.map(p => p.id === updated.id ? updated : p))
    }
    setEditing(null)
    setCreating(false)
  }

  const handleToggleActive = async (pizza: Pizza) => {
    const updated = { ...pizza, is_active: !pizza.is_active }
    setPizzas(pizzas.map(p => p.id === pizza.id ? updated : p))
    await supabase.from('pizzas').update({ is_active: !pizza.is_active }).eq('id', pizza.id)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-display font-bold text-xl">Pizzen verwalten</h2>
        <button
          onClick={() => { setCreating(true); setEditing({} as Pizza) }}
          className="bg-pizza-red text-white font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 hover:bg-pizza-red-dark transition-all active:scale-95"
        >
          <Plus className="w-5 h-5" /> Neue Pizza
        </button>
      </div>

      <div className="grid gap-3">
        {pizzas.map(pizza => (
          <div key={pizza.id} className="card p-4 flex items-center gap-4">
            <img
              src={pizza.image_url}
              alt={pizza.name}
              className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold truncate">{pizza.name}</p>
                {!pizza.is_active && (
                  <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">Ausgeblendet</span>
                )}
              </div>
              <p className="text-xs text-gray-500 truncate">{pizza.description}</p>
              <p className="text-sm mt-0.5">
                <span className="text-pizza-red font-semibold">
                  26cm: {formatPizzaPrice(pizza.price_26)}
                </span>
                <span className="text-gray-300 mx-2">|</span>
                <span className="text-pizza-red font-semibold">
                  32cm: {formatPizzaPrice(pizza.price_32)}
                </span>
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button
                onClick={() => handleToggleActive(pizza)}
                className={`p-2 rounded-lg transition-colors ${pizza.is_active ? 'text-pizza-green hover:bg-pizza-green/10' : 'text-gray-400 hover:bg-gray-100'}`}
                title={pizza.is_active ? 'Sichtbar' : 'Ausgeblendet'}
              >
                {pizza.is_active ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </button>
              <button
                onClick={() => { setCreating(false); setEditing(pizza) }}
                className="p-2 rounded-lg text-gray-500 hover:text-pizza-red hover:bg-pizza-red/10 transition-colors"
              >
                <Edit3 className="w-5 h-5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <PizzaEditModal
          pizza={editing}
          creating={creating}
          onClose={() => { setEditing(null); setCreating(false) }}
          onSave={handleSave}
        />
      )}
    </div>
  )
}

// ─── Pizza Edit Modal ─────────────────────────────────────

interface PizzaEditModalProps {
  pizza: Pizza
  creating: boolean
  onClose: () => void
  onSave: (pizza: Pizza) => void
}

function PizzaEditModal({ pizza, creating, onClose, onSave }: PizzaEditModalProps) {
  const [name, setName] = useState(pizza.name || '')
  const [description, setDescription] = useState(pizza.description || '')
  const [ingredients, setIngredients] = useState(pizza.ingredients || '')
  const [imageUrl, setImageUrl] = useState(pizza.image_url || '')
  const [price26, setPrice26] = useState(String(pizza.price_26 ?? '7.50'))
  const [price32, setPrice32] = useState(String(pizza.price_32 ?? '11.00'))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async () => {
    setError('')

    if (!name.trim() || !description.trim() || !ingredients.trim() || !imageUrl.trim()) {
      setError('Bitte alle Felder ausfüllen.')
      return
    }

    const p26 = parseFloat(price26.replace(',', '.'))
    const p32 = parseFloat(price32.replace(',', '.'))

    if (isNaN(p26) || isNaN(p32) || p26 <= 0 || p32 <= 0) {
      setError('Bitte gültige Preise eingeben.')
      return
    }

    setSaving(true)

    const data = {
      name: name.trim(),
      description: description.trim(),
      ingredients: ingredients.trim(),
      image_url: imageUrl.trim(),
      price_26: p26,
      price_32: p32,
    }

    if (creating) {
      const { data: result, error } = await supabase
        .from('pizzas')
        .insert({ ...data, sort_order: 100 })
        .select()
        .single()

      if (error) {
        console.error('Supabase-Fehler beim Anlegen der Pizza:', error)
        setError(`Pizza konnte nicht angelegt werden: ${error.message}`)
        setSaving(false)
        return
      }

      if (!result) {
        setError('Supabase hat keine gespeicherte Pizza zurückgegeben.')
        setSaving(false)
        return
      }

      onSave(result as Pizza)
    } else {
      // updated_at wird absichtlich nicht mitgeschrieben, da diese Spalte
      // nicht in jedem bestehenden pizzas-Schema vorhanden ist.
      const { data: result, error } = await supabase
        .from('pizzas')
        .update(data)
        .eq('id', pizza.id)
        .select()
        .single()

      if (error) {
        console.error('Supabase-Fehler beim Speichern der Pizza:', error)
        setError(`Speichern fehlgeschlagen: ${error.message}`)
        setSaving(false)
        return
      }

      if (!result) {
        setError('Supabase hat keine gespeicherte Pizza zurückgegeben.')
        setSaving(false)
        return
      }

      onSave({ ...pizza, ...result } as Pizza)
    }

    setSaving(false)
  }

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto animate-slide-up">
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display font-bold text-xl">{creating ? 'Neue Pizza' : 'Pizza bearbeiten'}</h2>
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            {imageUrl && (
              <img src={imageUrl} alt="Vorschau" className="w-full h-40 rounded-xl object-cover" />
            )}

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1.5">Name</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="z.B. Margherita" className="input-field" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1.5">Beschreibung</label>
              <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Kurze Beschreibung" className="input-field" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1.5">Zutaten</label>
              <textarea value={ingredients} onChange={e => setIngredients(e.target.value)} placeholder="Zutaten durch Komma getrennt" rows={2} className="input-field resize-none" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1.5">Bild URL</label>
              <input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://..." className="input-field" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1.5">Preis 26cm (€)</label>
                <input value={price26} onChange={e => setPrice26(e.target.value)} placeholder="7.50" className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1.5">Preis 32cm (€)</label>
                <input value={price32} onChange={e => setPrice32(e.target.value)} placeholder="11.00" className="input-field" />
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">{error}</div>
            )}

            <div className="flex gap-3 pt-2">
              <button onClick={onClose} className="btn-secondary flex-1">Abbrechen</button>
              <button onClick={handleSave} disabled={saving} className="btn-primary flex-1">
                {saving ? 'Speichert...' : 'Speichern'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}