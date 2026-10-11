import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { Order, OrderStatus, Pizza, STATUS_LABELS, STATUS_COLORS, STATUS_FLOW } from '../../types'
import {
  Flame, LogOut, Bell, BellRing, Clock, Phone, MapPin, Store, Truck,
  ClipboardList, Edit3, Plus, X, ChevronRight, Check,
} from 'lucide-react'

type Tab = 'orders' | 'menu'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('orders')
  const [orders, setOrders] = useState<Order[]>([])
  const [pizzas, setPizzas] = useState<Pizza[]>([])
  const [loading, setLoading] = useState(true)
  const [newOrderCount, setNewOrderCount] = useState(0)
  const [soundOn, setSoundOn] = useState(true)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const initializedRef = useRef(false)
  const soundOnRef = useRef(true)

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
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false })
        .limit(50)

      if (data) {
        const ordersData = data as Order[]
        setOrders(ordersData)
      }

      const { data: pizzaData } = await supabase
        .from('pizzas')
        .select('*')
        .order('sort_order')
      setPizzas(pizzaData as Pizza[] || [])

      setLoading(false)
    }
    load()
  }, [])

  // Realtime subscription for new orders
  useEffect(() => {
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

          setOrders(prev => [fullOrder, ...prev])

          if (initializedRef.current) {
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
      .subscribe()

    setTimeout(() => { initializedRef.current = true }, 2000)

    return () => { supabase.removeChannel(channel) }
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    navigate('/admin')
  }

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o))
    await supabase.from('orders').update({ status, updated_at: new Date().toISOString() }).eq('id', orderId)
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1">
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
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {tab === 'orders' ? (
          <OrdersTab
            activeOrders={activeOrders}
            completedOrders={completedOrders}
            onStatusChange={handleStatusChange}
          />
        ) : (
          <MenuTab pizzas={pizzas} setPizzas={setPizzas} />
        )}
      </div>
    </div>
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
                isNew={false}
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
                isNew={false}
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
  const time = new Date(order.created_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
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
              <span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {time}</span>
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
                <span className="text-pizza-red font-semibold">26cm: {pizza.price_26.toFixed(2).replace('.', ',')}€</span>
                <span className="text-gray-300 mx-2">|</span>
                <span className="text-pizza-red font-semibold">32cm: {pizza.price_32.toFixed(2).replace('.', ',')}€</span>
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
  const [price26, setPrice26] = useState(String(pizza.price_26 || '7.50'))
  const [price32, setPrice32] = useState(String(pizza.price_32 || '11.00'))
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
        setError('Fehler beim Speichern.')
        setSaving(false)
        return
      }

      onSave(result as Pizza)
    } else {
      const { data: result, error } = await supabase
        .from('pizzas')
        .update({ ...data, updated_at: new Date().toISOString() })
        .eq('id', pizza.id)
        .select()
        .single()

      if (error) {
        setError('Fehler beim Speichern.')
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
