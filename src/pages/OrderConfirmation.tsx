import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle, Clock, Home, MapPin, Printer, Truck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Order, STATUS_COLORS, STATUS_FLOW, STATUS_LABELS } from '../types'

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

export default function OrderConfirmation() {
  const { orderNumber } = useParams()
  const { user, loading: authLoading } = useAuth()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let initialLoadComplete = false
    const number = Number(orderNumber)

    const loadOrder = async () => {
      if (!user || !Number.isSafeInteger(number) || number < 1) {
        if (active) {
          setOrder(null)
          setError(user ? 'Die Bestellnummer ist ungültig.' : '')
          setLoading(false)
        }
        return
      }

      const { data, error: loadError } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('user_id', user.id)
        .eq('order_number', number)
        .maybeSingle()
      if (!active) return

      if (loadError) {
        setError('Bestellung konnte nicht geladen werden. Bitte versuche es erneut.')
      } else {
        setError('')
        setOrder(data as Order | null)
      }
      setLoading(false)
      initialLoadComplete = true
    }

    if (!authLoading) void loadOrder()
    if (!user) return () => { active = false }

    const channel = supabase.channel(`customer-order-${user.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `user_id=eq.${user.id}`,
      }, payload => {
        const updated = payload.new as Order
        if (updated.order_number === number) {
          setOrder(current => current ? { ...current, ...updated, order_items: current.order_items } : current)
        }
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED' && initialLoadComplete) void loadOrder()
        if (status === 'CHANNEL_ERROR' && active) setError('Live-Status ist vorübergehend nicht verfügbar. Die Bestellung kann neu geladen werden.')
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [authLoading, orderNumber, user?.id])

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-pizza-cream flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-pizza-red border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-pizza-cream flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-3xl font-display font-bold text-pizza-charcoal mb-3">Bitte anmelden</h1>
        <p className="text-gray-600 mb-6">Der Bestellstatus ist nur im zugehörigen Kundenkonto sichtbar.</p>
        <Link to="/konto" className="btn-primary">Zum Kundenkonto</Link>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-pizza-cream flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-3xl font-display font-bold text-pizza-charcoal mb-3">Bestellung nicht gefunden</h1>
        <p role="alert" className="text-gray-600 mb-6">{error || 'Diese Bestellung ist nicht verfügbar.'}</p>
        <Link to="/konto" className="btn-primary">Meine Bestellungen</Link>
      </div>
    )
  }

  const currentStepIndex = STATUS_FLOW.indexOf(order.status)
  const statusDescription: Record<Order['status'], string> = {
    neu: 'Deine Bestellung ist bei uns eingegangen.',
    in_zubereitung: 'Deine Bestellung wird frisch zubereitet.',
    im_ofen: 'Deine Pizza ist im Ofen.',
    unterwegs: order.type === 'lieferung' ? 'Deine Bestellung ist auf dem Weg zu dir.' : 'Deine Bestellung ist zur Abholung bereit.',
    abgeschlossen: 'Deine Bestellung wurde abgeschlossen. Guten Appetit!',
    storniert: 'Diese Bestellung wurde storniert.',
  }

  return (
    <main className="receipt-print min-h-screen bg-pizza-cream pt-10 pb-12">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-pizza-green rounded-full mb-4 animate-bounce-in">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-4xl font-display font-bold text-pizza-charcoal mb-2">Bestellung erhalten!</h1>
          <p className="text-gray-500 text-lg">Bestellnummer: <span className="font-bold text-pizza-red">#{order.order_number}</span></p>
        </div>

        <section className="card p-6 mb-6">
          <div className="flex items-center gap-3 mb-4 pb-4 border-b border-pizza-cream-dark/30">
            {order.type === 'lieferung' ? <Truck className="w-5 h-5 text-pizza-red" /> : <Clock className="w-5 h-5 text-pizza-red" />}
            <p className="font-semibold">{statusDescription[order.status]}</p>
          </div>
          {order.status === 'storniert' ? (
            <p className="text-sm text-red-700">Bei Fragen kontaktiere bitte das Restaurant.</p>
          ) : (
            <ol aria-label="Bestellfortschritt" className="grid grid-cols-5 gap-2">
              {STATUS_FLOW.map((status, index) => (
                <li key={status} className="text-center">
                  <div className={`h-1.5 rounded-full mb-2 ${index <= currentStepIndex ? 'bg-pizza-red' : 'bg-pizza-cream-dark'}`} />
                  <span className={`text-[10px] sm:text-xs ${index === currentStepIndex ? 'font-bold text-pizza-charcoal' : 'text-gray-500'}`}>{STATUS_LABELS[status]}</span>
                </li>
              ))}
            </ol>
          )}
          {error && <p role="status" className="text-xs text-amber-800 mt-4">{error}</p>}
        </section>

        <section className="card p-6 mb-6">
          <h2 className="font-display font-bold text-lg mb-4">Bestelldetails</h2>
          <div className="space-y-2 text-sm text-gray-600 mb-4">
            <p className="font-medium text-pizza-charcoal">{order.customer_name}</p>
            <p>{new Date(order.created_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            <p>{order.type === 'lieferung' ? 'Lieferung' : 'Abholung'}</p>
            {order.delivery_time && <p>Wunschzeit: {new Date(order.delivery_time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })}</p>}
            {order.address && <p className="flex items-start gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0" />{order.address}</p>}
            {order.delivery_instructions && <p>Lieferhinweis: {order.delivery_instructions}</p>}
            {order.notes && <p>Bestellnotiz: {order.notes}</p>}
          </div>
          <div className="divide-y divide-pizza-cream-dark/50">
            {order.order_items?.map(item => (
              <div key={item.id} className="py-3 flex items-start gap-3">
                {item.pizza_image_url && <img src={item.pizza_image_url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{item.quantity}× {item.pizza_name}</p>
                  <p className="text-xs text-gray-500">{item.category_name} · {item.size}{item.toppings?.length ? ` · Extras: ${item.toppings.map(topping => topping.name).join(', ')}` : ''}</p>
                </div>
                <span className="font-semibold text-sm text-pizza-red">{euro.format(Number(item.line_total))}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-pizza-cream-dark/30 flex justify-between items-center">
            <span className="font-bold text-lg">Gesamt</span>
            <span className="font-bold text-pizza-red text-xl">{euro.format(Number(order.total))}</span>
          </div>
          <div className="mt-3 bg-pizza-green/10 rounded-xl px-4 py-3 text-sm text-pizza-green-dark font-medium">
            Barzahlung {order.type === 'lieferung' ? 'bei Lieferung' : 'bei Abholung'}
          </div>
        </section>

        <div className="flex flex-col sm:flex-row gap-3 print:hidden">
          <button type="button" onClick={() => window.print()} className="btn-secondary flex-1 inline-flex items-center justify-center gap-2">
            <Printer className="w-5 h-5" /> Beleg drucken / als PDF speichern
          </button>
          <Link to="/konto" className="btn-secondary flex-1 flex items-center justify-center gap-2"><Home className="w-5 h-5" /> Kundenkonto</Link>
        </div>
      </div>
    </main>
  )
}
