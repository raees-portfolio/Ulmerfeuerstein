import { useCallback, useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { LoyaltyProgram, LoyaltyRuleType, MenuCategory, MenuItem, Order, OrderStatus, Pizza, STATUS_LABELS, STATUS_COLORS, STATUS_FLOW, Topping } from '../../types'
import MenuManagement from './MenuManagement'
import DeliveryManagement from './DeliveryManagement'
import {
  Flame, LogOut, Bell, BellRing, Clock, Phone, MapPin, Store, Truck,
  CalendarDays, ClipboardList, Edit3, Plus, X, ChevronLeft, ChevronRight, Check, Award,
} from 'lucide-react'
import { getBerlinCalendarDate, getBerlinDayRange } from '../../lib/scheduling'
import { Html5Qrcode } from 'html5-qrcode'

type Tab = 'orders' | 'history' | 'menu' | 'delivery' | 'loyalty'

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
        supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(50),
        supabase.from('menu_categories').select('*').order('sort_order'),
        supabase.from('menu_items').select('*, menu_categories(name, slug), menu_item_variants(*)').order('sort_order'),
        supabase.from('toppings').select('*').order('sort_order'),
      ])
      const dataError = ordersResult.error || categoriesResult.error || itemsResult.error || toppingsResult.error
      if (dataError) {
        setLoadError('Dashboarddaten konnten nicht vollständig geladen werden. Bitte prüfe die Adminrechte und Datenbankmigrationen.')
      } else {
        const loadedOrders = (ordersResult.data || []) as Order[]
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
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) {
        setRealtimeError('Bestellungen konnten nach der Live-Verbindung nicht synchronisiert werden.')
        return
      }
      const fetchedOrders = (data || []) as Order[]
      fetchedOrders.forEach(order => seenOrderIdsRef.current.add(order.id))
      setOrders(current => {
        const merged = new Map(current.map(order => [order.id, order]))
        fetchedOrders.forEach(order => merged.set(order.id, order))
        return [...merged.values()]
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .slice(0, 50)
      })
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

  const activeOrders = orders.filter(o => !['abgeschlossen', 'storniert'].includes(o.status))
  const completedOrders = orders.filter(o => ['abgeschlossen', 'storniert'].includes(o.status))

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
          <OrdersTab
            activeOrders={activeOrders}
            completedOrders={completedOrders}
            onStatusChange={handleStatusChange}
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

function OrderHistoryTab() {
  const [selectedDate, setSelectedDate] = useState(getBerlinCalendarDate)
  const [calendarMonth, setCalendarMonth] = useState(getBerlinCalendarDate().slice(0, 7))
  const [monthCounts, setMonthCounts] = useState<Record<string, number>>({})
  const [monthLoading, setMonthLoading] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
    const channel = supabase.channel(`order-history-${selectedDate}`)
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

  const normalizedSearch = search.trim().toLocaleLowerCase('de-DE')
  const filteredOrders = orders.filter(order => {
    const matchesText = !normalizedSearch
      || String(order.order_number).includes(normalizedSearch)
      || order.customer_name.toLocaleLowerCase('de-DE').includes(normalizedSearch)
    return matchesText && (statusFilter === 'all' || order.status === statusFilter)
  })
  const revenueOrders = orders.filter(order => order.status !== 'storniert')
  const dailyRevenue = revenueOrders.reduce((sum, order) => sum + Number(order.total), 0)
  const averageOrder = revenueOrders.length ? dailyRevenue / revenueOrders.length : 0
  const completedCount = orders.filter(order => order.status === 'abgeschlossen').length
  const cancelledCount = orders.filter(order => order.status === 'storniert').length
  const openCount = orders.length - completedCount - cancelledCount
  const popularProducts = Array.from(orders.reduce((counts, order) => {
    for (const item of order.order_items || []) {
      counts.set(item.pizza_name, (counts.get(item.pizza_name) || 0) + item.quantity)
    }
    return counts
  }, new Map<string, number>()).entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
  const [calendarYear, calendarMonthNumber] = calendarMonth.split('-').map(Number)
  const firstCalendarDate = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1))
  const mondayOffset = (firstCalendarDate.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(calendarYear, calendarMonthNumber, 0)).getUTCDate()
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const dayNumber = index - mondayOffset + 1
    if (dayNumber < 1 || dayNumber > daysInMonth) return null
    return `${calendarMonth}-${String(dayNumber).padStart(2, '0')}`
  })
  const shiftMonth = (offset: number) => {
    const shifted = new Date(Date.UTC(calendarYear, calendarMonthNumber - 1 + offset, 1))
    const nextMonth = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`
    setCalendarMonth(nextMonth)
  }
  const monthLabel = firstCalendarDate.toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl">Bestellhistorie</h2>
          <p className="text-sm text-gray-500">Tagesübersicht in der Zeitzone Europe/Berlin.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm text-gray-600">Tag
            <input type="date" value={selectedDate} onChange={event => {
              setSelectedDate(event.target.value)
              setCalendarMonth(event.target.value.slice(0, 7))
            }} className="input-field mt-1" />
          </label>
          <label className="text-sm text-gray-600">Suche
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Bestellnummer oder Name" className="input-field mt-1" />
          </label>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <button type="button" onClick={() => shiftMonth(-1)} className="p-2 rounded-lg hover:bg-pizza-cream-dark/30" aria-label="Vorheriger Monat">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h3 className="font-display font-bold text-lg capitalize">{monthLabel}</h3>
          <button type="button" onClick={() => shiftMonth(1)} className="p-2 rounded-lg hover:bg-pizza-cream-dark/30" aria-label="Nächster Monat">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        {monthLoading ? (
          <div className="py-8 flex justify-center"><div className="animate-spin rounded-full h-7 w-7 border-3 border-pizza-red border-t-transparent" /></div>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-1 mb-1 text-center text-xs font-semibold text-gray-500">
              {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(day => <span key={day}>{day}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((date, index) => date ? (
                <button
                  type="button"
                  key={date}
                  onClick={() => setSelectedDate(date)}
                  className={`min-h-14 sm:min-h-16 rounded-lg border p-1 sm:p-2 text-left transition-colors ${
                    date === selectedDate
                      ? 'border-pizza-red bg-pizza-red text-white'
                      : 'border-pizza-cream-dark/60 bg-white hover:border-pizza-red/60'
                  }`}
                >
                  <span className="block text-sm font-semibold">{Number(date.slice(-2))}</span>
                  <span className={`block mt-1 text-xs ${date === selectedDate ? 'text-white/90' : 'text-gray-500'}`}>
                    {monthCounts[date] || 0} {monthCounts[date] === 1 ? 'Bestellung' : 'Bestellungen'}
                  </span>
                </button>
              ) : <span key={`empty-${index}`} />)}
            </div>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <HistoryMetric label="Bestellungen" value={String(orders.length)} />
        <HistoryMetric label="Offen" value={String(openCount)} />
        <HistoryMetric label="Abgeschlossen" value={String(completedCount)} />
        <HistoryMetric label="Storniert" value={String(cancelledCount)} />
        <HistoryMetric label="Tagesumsatz" value={money.format(dailyRevenue)} />
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="font-display font-bold text-lg mb-1">Durchschnittlicher Bestellwert</h3>
          <p className="text-2xl font-bold text-pizza-red">{money.format(averageOrder)}</p>
          <p className="text-xs text-gray-500 mt-1">Stornierte Bestellungen sind aus Umsatz und Durchschnitt ausgeschlossen.</p>
        </div>
        <div className="card p-5">
          <h3 className="font-display font-bold text-lg mb-3">Häufigste Produkte</h3>
          {popularProducts.length ? (
            <ol className="space-y-2">{popularProducts.map(([name, count]) => <li key={name} className="flex justify-between gap-3 text-sm"><span>{name}</span><strong>{count}×</strong></li>)}</ol>
          ) : <p className="text-sm text-gray-500">Für diesen Tag liegen keine Produktdaten vor.</p>}
        </div>
      </div>

      <label className="block max-w-xs text-sm text-gray-600">Status filtern
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as OrderStatus | 'all')} className="input-field mt-1">
          <option value="all">Alle Status</option>
          {Object.entries(STATUS_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
        </select>
      </label>

      {loading ? (
        <div className="py-12 flex justify-center"><div className="animate-spin rounded-full h-9 w-9 border-4 border-pizza-red border-t-transparent" /></div>
      ) : (
        <OrdersTab
          activeOrders={filteredOrders.filter(order => !['abgeschlossen', 'storniert'].includes(order.status))}
          completedOrders={filteredOrders.filter(order => ['abgeschlossen', 'storniert'].includes(order.status))}
          onStatusChange={async (id, status) => {
            const { error: updateError } = await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
            if (updateError) setError('Bestellstatus konnte nicht gespeichert werden.')
            else await loadOrders()
          }}
        />
      )}
    </section>
  )
}

function HistoryMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-pizza-cream-dark/60 rounded-xl p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="font-display font-bold text-xl mt-1">{value}</p>
    </div>
  )
}

// ─── Orders Tab ───────────────────────────────────────────

function LoyaltyManagement() {
  const emptyProgram = {
    name: '',
    description: '',
    reward_description: '',
    rule_type: 'orders' as LoyaltyRuleType,
    target_value: 1,
    target_item_name: '',
    stamp_goal: 10,
    is_active: true,
  }
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([])
  const [form, setForm] = useState(emptyProgram)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [cardCode, setCardCode] = useState('')
  const [selectedProgramId, setSelectedProgramId] = useState('')
  const [stampCount, setStampCount] = useState(1)
  const [actionMessage, setActionMessage] = useState('')
  const [orderNumber, setOrderNumber] = useState('')

  const loadPrograms = useCallback(async () => {
    setLoading(true)
    const { data, error: loadError } = await supabase
      .from('loyalty_programs')
      .select('*')
      .order('created_at', { ascending: false })
    if (loadError) setError('Stempelkarten konnten nicht geladen werden.')
    else {
      setError('')
      const loaded = (data || []) as LoyaltyProgram[]
      setPrograms(loaded)
      setSelectedProgramId(current => current || loaded.find(program => program.is_active)?.id || '')
    }
    setLoading(false)
  }, [])

  useEffect(() => { void loadPrograms() }, [loadPrograms])

  const resetForm = () => {
    setEditingId(null)
    setForm(emptyProgram)
  }

  const saveProgram = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim() || !form.reward_description.trim() || form.stamp_goal < 1) {
      setError('Name, Belohnung und mindestens ein Stempel sind erforderlich.')
      return
    }
    if (form.rule_type === 'item' && !form.target_item_name.trim()) {
      setError('Bitte den Namen des Produkts für diese Stempelkarte angeben.')
      return
    }
    setSaving(true)
    setError('')
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      reward_description: form.reward_description.trim(),
      rule_type: form.rule_type,
      target_value: form.rule_type === 'spend' ? Math.max(1, Number(form.target_value)) : 1,
      target_item_name: form.rule_type === 'item' ? form.target_item_name.trim() : '',
      stamp_goal: Math.round(form.stamp_goal),
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    }
    const result = editingId
      ? await supabase.from('loyalty_programs').update(payload).eq('id', editingId)
      : await supabase.from('loyalty_programs').insert(payload)
    if (result.error) setError('Stempelkarte konnte nicht gespeichert werden.')
    else {
      resetForm()
      await loadPrograms()
    }
    setSaving(false)
  }

  const editProgram = (program: LoyaltyProgram) => {
    setEditingId(program.id)
    setForm({
      name: program.name,
      description: program.description,
      reward_description: program.reward_description,
      rule_type: program.rule_type,
      target_value: Number(program.target_value),
      target_item_name: program.target_item_name,
      stamp_goal: program.stamp_goal,
      is_active: program.is_active,
    })
  }

  const toggleProgram = async (program: LoyaltyProgram) => {
    const { error: updateError } = await supabase
      .from('loyalty_programs')
      .update({ is_active: !program.is_active, updated_at: new Date().toISOString() })
      .eq('id', program.id)
    if (updateError) setError('Aktivierung konnte nicht geändert werden.')
    else await loadPrograms()
  }

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop()
      } catch {
        // The scanner may already be stopped.
      }
    }
    scannerRef.current = null
    setScannerOpen(false)
  }

  const startScanner = async () => {
    setActionMessage('')
    setScannerOpen(true)
    await new Promise(resolve => window.setTimeout(resolve, 50))
    try {
      const scanner = new Html5Qrcode('loyalty-scanner')
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        decoded => {
          setCardCode(decoded.trim().toUpperCase())
          setActionMessage('Karten-Code wurde gescannt. Bitte Aktion bestätigen.')
          void stopScanner()
        },
        () => undefined,
      )
    } catch {
      setScannerOpen(false)
      setActionMessage('Kamera konnte nicht gestartet werden. Verwende den manuellen Karten-Code.')
    }
  }

  const verifyOrder = async () => {
    if (!cardCode.trim() || !orderNumber.trim()) {
      setActionMessage('Bitte Karten-Code und Bestellnummer eingeben.')
      return
    }
    const { data, error: rpcError } = await supabase.rpc('admin_verify_completed_loyalty_order', {
      p_card_code: cardCode.trim(),
      p_order_number: Number(orderNumber),
    })
    if (rpcError) setActionMessage(rpcError.message)
    else {
      const result = data as { already_awarded: boolean; current_stamps: number; stamp_goal: number; customer_name: string; available_vouchers: number }
      setActionMessage(result.already_awarded
        ? `Bestellung #${orderNumber} von ${result.customer_name} wurde bereits mit einem Stempel gewertet. Aktuell ${result.current_stamps}/${result.stamp_goal}.`
        : `Bestellung #${orderNumber} ist abgeschlossen, wurde aber noch nicht bewertet.`)
    }
  }

  const grantStamp = async () => {
    if (!selectedProgramId || !cardCode.trim()) {
      setActionMessage('Bitte Karten-Code und Programm auswählen.')
      return
    }
    setActionMessage('')
    const { data, error: rpcError } = await supabase.rpc('admin_grant_loyalty_stamp', {
      p_card_code: cardCode.trim(),
      p_program_id: selectedProgramId,
      p_stamps: stampCount,
    })
    if (rpcError) setActionMessage(rpcError.message)
    else {
      const result = data as { current_stamps: number; stamp_goal: number }
      setActionMessage(`Erfolgreich: ${stampCount} Stempel gutgeschrieben. Aktuell ${result.current_stamps} von ${result.stamp_goal}.`)
    }
  }

  const redeemCard = async () => {
    if (!selectedProgramId || !cardCode.trim()) {
      setActionMessage('Bitte Karten-Code und Programm auswählen.')
      return
    }
    const confirmed = window.confirm('Belohnung jetzt einlösen und Stempel abziehen?')
    if (!confirmed) return
    const { data, error: rpcError } = await supabase.rpc('admin_redeem_loyalty_card', {
      p_card_code: cardCode.trim(),
      p_program_id: selectedProgramId,
    })
    if (rpcError) setActionMessage(rpcError.message)
    else {
      const result = data as { current_stamps: number; stamp_goal: number }
      setActionMessage(`Belohnung eingelöst. Verbleibende Stempel: ${result.current_stamps}.`)
    }
  }

  return (
    <section className="grid lg:grid-cols-[22rem_minmax(0,1fr)] gap-6">
      <form onSubmit={saveProgram} className="card p-5 h-fit space-y-3">
        <h2 className="font-display font-bold text-xl">{editingId ? 'Stempelkarte bearbeiten' : 'Neue Stempelkarte'}</h2>
        <label className="block text-sm text-gray-600">Name
          <input value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} className="input-field mt-1" placeholder="Pizzaliebhaber" />
        </label>
        <label className="block text-sm text-gray-600">Beschreibung
          <textarea value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} className="input-field mt-1" rows={2} />
        </label>
        <label className="block text-sm text-gray-600">Bedingung
          <select value={form.rule_type} onChange={event => setForm(current => ({ ...current, rule_type: event.target.value as LoyaltyRuleType }))} className="input-field mt-1">
            <option value="orders">Nach abgeschlossenen Bestellungen</option>
            <option value="spend">Nach Umsatz pro Bestellung</option>
            <option value="item">Nach bestimmtem Produkt</option>
          </select>
        </label>
        {form.rule_type === 'spend' && (
          <label className="block text-sm text-gray-600">Ein Stempel ab jedem Umsatzbetrag (€)
            <input type="number" min="1" step="0.01" value={form.target_value} onChange={event => setForm(current => ({ ...current, target_value: Number(event.target.value) }))} className="input-field mt-1" />
          </label>
        )}
        {form.rule_type === 'item' && (
          <label className="block text-sm text-gray-600">Exakter Produktname
            <input value={form.target_item_name} onChange={event => setForm(current => ({ ...current, target_item_name: event.target.value }))} className="input-field mt-1" placeholder="Margherita" />
          </label>
        )}
        <label className="block text-sm text-gray-600">Anzahl Stempel bis zur Belohnung
          <input type="number" min="1" max="100" value={form.stamp_goal} onChange={event => setForm(current => ({ ...current, stamp_goal: Number(event.target.value) }))} className="input-field mt-1" />
        </label>
        <label className="block text-sm text-gray-600">Belohnung
          <input value={form.reward_description} onChange={event => setForm(current => ({ ...current, reward_description: event.target.value }))} className="input-field mt-1" placeholder="Kostenlose Pizza nach 10 Bestellungen" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.is_active} onChange={event => setForm(current => ({ ...current, is_active: event.target.checked }))} />
          Aktiv
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button disabled={saving} className="btn-primary flex-1">{saving ? 'Speichert...' : editingId ? 'Änderungen speichern' : 'Stempelkarte erstellen'}</button>
          {editingId && <button type="button" onClick={resetForm} className="btn-secondary">Abbrechen</button>}
        </div>
      </form>

      <div className="space-y-3">
        <section className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display font-bold text-xl">Karte scannen</h2>
              <p className="text-xs text-gray-500">Nur angemeldete Mitarbeitende können Stempel verbuchen.</p>
            </div>
            <button type="button" onClick={() => scannerOpen ? void stopScanner() : void startScanner()} className="btn-secondary whitespace-nowrap">
              {scannerOpen ? 'Kamera schließen' : 'QR scannen'}
            </button>
          </div>
          {scannerOpen && <div id="loyalty-scanner" className="mb-4 overflow-hidden rounded-xl bg-black" />}
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block text-sm text-gray-600">Karten-Code
              <input value={cardCode} onChange={event => setCardCode(event.target.value.toUpperCase())} className="input-field mt-1 font-mono" placeholder="CODE EINSCANNEN" />
            </label>
            <label className="block text-sm text-gray-600">Stempelkarte
              <select value={selectedProgramId} onChange={event => setSelectedProgramId(event.target.value)} className="input-field mt-1">
                <option value="">Programm auswählen</option>
                {programs.filter(program => program.is_active).map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
              </select>
            </label>
            <label className="block text-sm text-gray-600">Bestellnummer
              <input value={orderNumber} onChange={event => setOrderNumber(event.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" className="input-field mt-1" placeholder="z. B. 1042" />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <button type="button" onClick={() => void verifyOrder()} className="btn-primary">Bestellung prüfen</button>
            <button type="button" onClick={() => void redeemCard()} className="btn-secondary border-pizza-red text-pizza-red">Belohnung einlösen</button>
          </div>
          {actionMessage && <p role="status" className="mt-3 rounded-lg bg-pizza-cream px-3 py-2 text-sm text-gray-700">{actionMessage}</p>}
        </section>
        <h2 className="font-display font-bold text-xl">Konfigurierte Karten</h2>
        {loading ? (
          <div className="py-10 flex justify-center"><div className="animate-spin rounded-full h-9 w-9 border-4 border-pizza-red border-t-transparent" /></div>
        ) : programs.length === 0 ? (
          <div className="card p-8 text-center text-gray-500">Noch keine digitale Stempelkarte konfiguriert.</div>
        ) : programs.map(program => (
          <article key={program.id} className="card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-lg">{program.name}</h3>
                  <span className={`text-xs px-2 py-1 rounded-full ${program.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{program.is_active ? 'Aktiv' : 'Inaktiv'}</span>
                </div>
                <p className="text-sm text-gray-600 mt-1">{program.description || 'Keine Beschreibung'}</p>
                <p className="text-sm text-pizza-red font-semibold mt-2">{program.reward_description}</p>
                <p className="text-xs text-gray-500 mt-2">
                  {program.rule_type === 'orders' && `${program.stamp_goal} abgeschlossene Bestellungen`}
                  {program.rule_type === 'spend' && `je ${Number(program.target_value).toFixed(2).replace('.', ',')} € Umsatz`}
                  {program.rule_type === 'item' && `je ${program.target_item_name || 'bestimmtes Produkt'}`}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => editProgram(program)} className="p-2 text-gray-500 hover:text-pizza-red" title="Bearbeiten"><Edit3 className="w-4 h-4" /></button>
                <button type="button" onClick={() => void toggleProgram(program)} className="p-2 text-gray-500 hover:text-pizza-red" title={program.is_active ? 'Deaktivieren' : 'Aktivieren'}>
                  {program.is_active ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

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
            <p className="font-bold text-pizza-red text-lg">{order.total.toFixed(2).replace('.', ',')}€</p>
            <p className="text-xs text-gray-400">{order.order_items?.length || 0} Artikel</p>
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
