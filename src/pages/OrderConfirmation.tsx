import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle, Clock, Phone, MapPin, Home } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Order } from '../types'

export default function OrderConfirmation() {
  const { orderNumber } = useParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadOrder() {
      const { data } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('order_number', parseInt(orderNumber!))
        .maybeSingle()

      setOrder(data as Order | null)
      setLoading(false)
    }
    loadOrder()
  }, [orderNumber])

  if (loading) {
    return (
      <div className="min-h-screen bg-pizza-cream flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-pizza-red border-t-transparent" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-pizza-cream flex flex-col items-center justify-center px-4 pt-20">
        <h1 className="text-3xl font-display font-bold text-pizza-charcoal mb-3">Bestellung nicht gefunden</h1>
        <Link to="/" className="btn-primary">Zur Startseite</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pizza-cream pt-20 pb-12">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-pizza-green rounded-full mb-4 animate-bounce-in">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-4xl font-display font-bold text-pizza-charcoal mb-2">Bestellung erhalten!</h1>
          <p className="text-gray-500 text-lg">
            Bestellnummer: <span className="font-bold text-pizza-red">#{order.order_number}</span>
          </p>
        </div>

        <div className="card p-6 mb-6">
          <div className="flex items-center gap-3 mb-4 pb-4 border-b border-pizza-cream-dark/30">
            <Clock className="w-5 h-5 text-pizza-red" />
            <p className="font-semibold">
              {order.type === 'lieferung'
                ? 'Deine Pizza ist unterwegs! Geschätzte Lieferzeit: 30 Minuten.'
                : 'Deine Pizza wird zubereitet! Abholung in ca. 20 Minuten.'}
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-gray-600">
              <span className="font-medium text-pizza-charcoal">{order.customer_name}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <Phone className="w-4 h-4 text-gray-400" /> {order.phone}
            </div>
            {order.address && (
              <div className="flex items-center gap-2 text-gray-600">
                <MapPin className="w-4 h-4 text-gray-400" /> {order.address}
              </div>
            )}
            {order.notes && (
              <p className="text-gray-500 italic mt-2">Notiz: {order.notes}</p>
            )}
          </div>
        </div>

        <div className="card p-6 mb-6">
          <h2 className="font-display font-bold text-lg mb-4">Bestellte Pizzen</h2>
          <div className="space-y-3">
            {order.order_items?.map(item => (
              <div key={item.id} className="flex gap-3 items-center">
                <img
                  src={item.pizza_image_url || ''}
                  alt={item.pizza_name}
                  className="w-14 h-14 rounded-lg object-cover flex-shrink-0"
                />
                <div className="flex-1">
                  <p className="font-semibold text-sm">{item.quantity}× {item.pizza_name} ({item.size})</p>
                  {item.toppings.length > 0 && (
                    <p className="text-xs text-pizza-green">+ {item.toppings.map(t => t.name).join(', ')}</p>
                  )}
                </div>
                <span className="font-bold text-pizza-red">{item.line_total.toFixed(2).replace('.', ',')}€</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-pizza-cream-dark/30 flex justify-between items-center">
            <span className="font-bold text-lg">Gesamt</span>
            <span className="font-bold text-pizza-red text-xl">{order.total.toFixed(2).replace('.', ',')}€</span>
          </div>
          <div className="mt-3 bg-pizza-green/10 rounded-xl px-4 py-3 text-sm text-pizza-green-dark font-medium">
            Barzahlung {order.type === 'lieferung' ? 'bei Lieferung' : 'bei Abholung'}
          </div>
        </div>

        <Link to="/" className="btn-secondary w-full flex items-center justify-center gap-2">
          <Home className="w-5 h-5" /> Zurück zur Startseite
        </Link>
      </div>
    </div>
  )
}
