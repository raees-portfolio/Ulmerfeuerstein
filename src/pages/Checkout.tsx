import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShoppingBag, Plus, Minus, Trash2, Truck, Store, Check, UserCheck, Lock } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import AuthModal from '../components/AuthModal'

export default function Checkout() {
  const { items, total, removeItem, updateQuantity, clearCart } = useCart()
  const { user, profile } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [street, setStreet] = useState('')
  const [houseNumber, setHouseNumber] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [city, setCity] = useState('')
  const [type, setType] = useState<'lieferung' | 'abholung'>('lieferung')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)

  // Unsichtbares Bot-Feld (Honeypot)
  const [hpField, setHpField] = useState('')

  // Profil-Daten automatisch eintragen, wenn der User eingeloggt ist
  useEffect(() => {
    if (profile) {
      if (profile.full_name) setName(profile.full_name)
      if (profile.phone) setPhone(profile.phone)
      if (profile.address) {
        // Versuche die Adresse grob aufzuteilen, falls sie als Gesamtstring gespeichert ist
        setStreet(profile.address)
      }
    }
  }, [profile])
const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!user) {
      setError('Bitte melde dich an, um zu bestellen.')
      setIsAuthModalOpen(true)
      return
    }

    // SICHERHEIT: Prüfen, ob die E-Mail-Adresse verifiziert wurde!
    // Supabase speichert das Verifizierungsdatum in user.email_confirmed_at
    if (!user.email_confirmed_at) {
      setError('Bitte bestätige zuerst deine E-Mail-Adresse über den Link, den wir dir gesendet haben, bevor du bestellst.')
      return
    }

    // ... ab hier geht die normale Validierung weiter (Bot-Schutz, Name, Telefon, Adresse etc.)

    // 1. Bot-Schutz (Honeypot)
    if (hpField.trim() !== '') {
      setError('Spam erkannt.')
      return
    }

    // 2. Name: Vor- und Nachname mit je min. 2 Zeichen
    const cleanName = name.trim()
    const nameParts = cleanName.split(/\s+/)
    if (nameParts.length < 2 || nameParts[0].length < 2 || nameParts[1].length < 2) {
      setError('Bitte gib deinen vollständigen Vor- und Nachnamen ein.')
      return
    }

    // 3. Telefonnummer: Muss mit 0 oder + beginnen
    const cleanPhone = phone.trim()
    const phoneRegex = /^(\+49|0)[\d\s\-]{7,15}$/
    if (!phoneRegex.test(cleanPhone)) {
      setError('Bitte gib eine gültige Telefonnummer mit Vorwahl an (z.B. 0173 1234567).')
      return
    }

    // 4. Adresse (bei Lieferung): Feste PLZ-Prüfung für dein Liefergebiet
    let fullAddress = ''
    if (type === 'lieferung') {
      const allowedPLZs = ['89231', '89233', '89073', '89075', '89077', '89079'] // An deine Region anpassen
      
      if (!street.trim() || street.trim().length < 3) {
        setError('Bitte gib eine gültige Straße ein.')
        return
      }
      if (!houseNumber.trim()) {
        setError('Bitte gib deine Hausnummer an.')
        return
      }
      if (postalCode.trim() && !allowedPLZs.includes(postalCode.trim())) {
        setError(`Wir liefern aktuell nur in folgende PLZ-Gebiete: ${allowedPLZs.join(', ')}`)
        return
      }
      fullAddress = `${street.trim()} ${houseNumber.trim()}, ${postalCode.trim()} ${city.trim()}`.trim()
    }

    if (items.length === 0) {
      setError('Dein Warenkorb ist leer.')
      return
    }

    setSubmitting(true)

    try {
      const orderNumber = parseInt(Date.now().toString().slice(-6), 10)

      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert([
          {
            order_number: orderNumber,
            user_id: user.id, // Verknüpfung mit dem Kundenkonto
            customer_name: cleanName,
            phone: cleanPhone,
            address: type === 'lieferung' ? fullAddress : null,
            type,
            notes: notes.trim() || null,
            total: Number(total || 0),
            status: 'new'
          }
        ])
        .select()

      if (orderError) throw orderError

      const newOrder = orderData && orderData[0]
      if (!newOrder) throw new Error("Bestellung konnte nicht zurückgelesen werden.")

      if (items.length > 0) {
        const orderItems = items.map(item => {
          const uPrice = Number(item.unit_price ?? item.price ?? 0)
          const lTotal = Number(item.line_total ?? (uPrice * item.quantity))

          return {
            order_id: newOrder.id,
            pizza_name: item.pizza_name,
            pizza_image_url: item.pizza_image_url,
            size: item.size,
            quantity: item.quantity,
            unit_price: uPrice,
            toppings: item.toppings,
            line_total: lTotal,
          }
        })

        const { error: itemsError } = await supabase.from('order_items').insert(orderItems)
        if (itemsError) throw itemsError
      }

      clearCart()
      navigate(`/bestellt/${newOrder.order_number || orderNumber}`)

    } catch (err: any) {
      console.error("Fehler bei der Bestellung:", err)
      const msg = err?.message || err?.details || 'Unbekannter Fehler'
      setError(`Bestellung konnte nicht gesendet werden: ${msg}`)
    } finally {
      setSubmitting(false)
    }
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-pizza-cream flex flex-col items-center justify-center px-4 pt-20">
        <ShoppingBag className="w-20 h-20 text-pizza-cream-dark mb-6" />
        <h1 className="text-3xl font-display font-bold text-pizza-charcoal mb-3">Dein Warenkorb ist leer</h1>
        <p className="text-gray-500 mb-6 text-center">Schau dir unser Menü an und wähle deine Lieblingspizza!</p>
        <Link to="/" className="btn-primary">Zum Menü</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pizza-cream pt-20 pb-12">
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />

      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-600 hover:text-pizza-red transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" /> Weiter bestellen
        </Link>

        <h1 className="text-4xl font-display font-bold text-pizza-charcoal mb-8">Checkout</h1>

        {/* Hinweis, wenn nicht eingeloggt */}
        {!user && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-amber-600" />
              <p className="text-sm text-amber-800">
                Bitte melde dich an oder erstelle ein Konto, um bestellen zu können.
              </p>
            </div>
            <button 
              type="button" 
              onClick={() => setIsAuthModalOpen(true)}
              className="btn-primary text-sm py-2 px-4"
            >
              Anmelden / Registrieren
            </button>
          </div>
        )}

        {user && (
          <div className="mb-6 p-3 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2 text-green-800 text-sm font-medium">
            <UserCheck className="w-5 h-5 text-green-600" />
            Eingeloggt als {user.email} (Deine Daten wurden automatisch geladen)
          </div>
        )}

        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <form onSubmit={handleSubmit} className="space-y-6">
              
              {/* Unsichtbares Bot-Feld (Honeypot) */}
              <div style={{ display: 'none' }} aria-hidden="true">
                <input 
                  type="text" 
                  name="website" 
                  value={hpField} 
                  onChange={e => setHpField(e.target.value)} 
                  tabIndex={-1} 
                  autoComplete="off" 
                />
              </div>

              <div className="card p-5">
                <h2 className="font-display font-bold text-xl mb-4">Lieferung oder Abholung?</h2>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setType('lieferung')}
                    className={`flex items-center gap-3 rounded-xl border-2 p-4 transition-all ${
                      type === 'lieferung'? 'border-pizza-red bg-pizza-red/5' : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <Truck className={`w-6 h-6 ${type === 'lieferung'? 'text-pizza-red' : 'text-gray-400'}`} />
                    <div className="text-left">
                      <p className="font-bold">Lieferung</p>
                      <p className="text-xs text-gray-500">nach Hause</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('abholung')}
                    className={`flex items-center gap-3 rounded-xl border-2 p-4 transition-all ${
                      type === 'abholung'? 'border-pizza-red bg-pizza-red/5' : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <Store className={`w-6 h-6 ${type === 'abholung'? 'text-pizza-red' : 'text-gray-400'}`} />
                    <div className="text-left">
                      <p className="font-bold">Abholung</p>
                      <p className="text-xs text-gray-500">selbst abholen</p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="card p-5 space-y-4">
                <h2 className="font-display font-bold text-xl">Kontaktdaten</h2>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1.5">Name *</label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Vor- und Nachname" className="input-field" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1.5">Telefonnummer *</label>
                  <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="z.B. 0173 1234567" className="input-field" required />
                </div>

                {type === 'lieferung' && (
                  <div className="space-y-3 pt-2">
                    <label className="block text-sm font-bold text-gray-700">Lieferadresse *</label>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <input type="text" value={street} onChange={e => setStreet(e.target.value)} placeholder="Straße" className="input-field" required />
                      </div>
                      <div>
                        <input type="text" value={houseNumber} onChange={e => setHouseNumber(e.target.value)} placeholder="Nr." className="input-field" required />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <input type="text" value={postalCode} onChange={e => setPostalCode(e.target.value)} placeholder="PLZ (z.B. 89231)" maxLength={5} className="input-field" required />
                      </div>
                      <div>
                        <input type="text" value={city} onChange={e => setCity(e.target.value)} placeholder="Ort" className="input-field" required />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1.5">Notiz (optional)</label>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="z.B. ohne Zwiebeln, klingeln bei..." rows={3} className="input-field resize-none" />
                </div>
              </div>

              <div className="card p-5 bg-pizza-cream-dark/20">
                <h2 className="font-display font-bold text-xl mb-2">Zahlung</h2>
                <div className="flex items-center gap-3 text-gray-700">
                  <div className="bg-pizza-green/10 text-pizza-green rounded-lg px-3 py-2 font-semibold text-sm">Barzahlung</div>
                  <span className="text-sm text-gray-500">{type === 'lieferung'? 'Bei Lieferung bar bezahlen' : 'Bei Abholung bar bezahlen'}</span>
                </div>
              </div>

              {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">{error}</div>}

              <button type="submit" disabled={submitting} className="btn-primary w-full text-lg py-4 flex items-center justify-center gap-2">
                {submitting ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
                    Bestellung wird gesendet...
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5" /> Bestellung abschicken ({Number(total ?? 0).toFixed(2).replace('.', ',')}€)
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2">
            <div className="card p-5 sticky top-24">
              <h2 className="font-display font-bold text-xl mb-4">Warenkorb ({items.length})</h2>
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                {items.map(item => (
                  <div key={item.id} className="flex gap-3 pb-4 border-b border-pizza-cream-dark/30 last:border-0 last:pb-0">
                    <img src={item.pizza_image_url} alt={item.pizza_name} className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{item.pizza_name}</p>
                      <p className="text-xs text-gray-500">{item.size}</p>
                      {item.toppings && item.toppings.length > 0 && (
                        <p className="text-xs text-pizza-green mt-0.5">+ {item.toppings.map(t => t.name).join(', ')}</p>
                      )}
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-7 h-7 rounded-lg border border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors"><Minus className="w-3 h-3" /></button>
                          <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                          <button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1)} className="w-7 h-7 rounded-lg border border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors"><Plus className="w-3 h-3" /></button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-pizza-red text-sm">
                            {Number(item.unit_price ?? item.price ?? item.line_total ?? 0).toFixed(2).replace('.', ',')} €
                          </span>
                          <button type="button" onClick={() => removeItem(item.id)} className="text-gray-400 hover:text-red-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-pizza-cream-dark/30">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-gray-600">Zwischensumme</span>
                  <span className="font-semibold">{Number(total ?? 0).toFixed(2).replace('.', ',')}€</span>
                </div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-gray-600">Lieferkosten</span>
                  <span className="font-semibold text-pizza-green">{type === 'lieferung' ? 'Kostenlos' : '—'}</span>
                </div>
                <div className="flex items-center justify-between text-lg">
                  <span className="font-bold">Gesamt</span>
                  <span className="font-bold text-pizza-red">{Number(total ?? 0).toFixed(2).replace('.', ',')}€</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}