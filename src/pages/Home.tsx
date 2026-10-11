import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Pizza, Topping } from '../types'
import Header from '../components/Header'
import PizzaCard from '../components/PizzaCard'
import { Flame, Clock, MapPin, Phone, Truck, Pizza as PizzaIcon } from 'lucide-react'

export default function Home() {
  const [pizzas, setPizzas] = useState<Pizza[]>([])
  const [toppings, setToppings] = useState<Topping[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    async function loadData() {
      const [pizzaRes, toppingRes] = await Promise.all([
        supabase.from('pizzas').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('toppings').select('*').eq('is_active', true).order('sort_order'),
      ])
      setPizzas(pizzaRes.data || [])
      setToppings(toppingRes.data || [])
      setLoading(false)
    }
    loadData()
  }, [])

  const filteredPizzas = pizzas.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.description.toLowerCase().includes(search.toLowerCase()) ||
    p.ingredients.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="min-h-screen">
      <Header />

      {/* Hero */}
      <section className="relative min-h-[600px] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="https://images.pexels.com/photos/5953552/pexels-photo-5953552.jpeg?auto=compress&cs=tinysrgb&w=1920"
            alt="Pizzeria"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/40 to-pizza-cream/90" />
        </div>

        <div className="relative z-10 text-center px-4 max-w-3xl mx-auto pt-20 pb-32">
          <div className="inline-flex items-center gap-2 bg-pizza-red/90 text-white px-4 py-1.5 rounded-full text-sm font-medium mb-6 animate-fade-in">
            <Flame className="w-4 h-4" /> Steinofen-Pizzen seit 1998
          </div>
          <h1 className="text-5xl sm:text-6xl md:text-7xl font-display font-bold text-white mb-4 drop-shadow-2xl animate-slide-up">
            Ulmer Feuerstein
          </h1>
          <p className="text-xl sm:text-2xl text-white/95 mb-8 font-body font-light drop-shadow-lg animate-slide-up">
            Authentische italienische Pizzen aus dem Holzsteinofen –<br className="hidden sm:block" />
            frisch zubereitet, heiß geliefert.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center animate-slide-up">
            <a href="#menu" className="bg-pizza-red text-white font-bold px-8 py-4 rounded-xl text-lg hover:bg-pizza-red-dark hover:shadow-xl transition-all duration-200 active:scale-95">
              Menü ansehen
            </a>
            <a href="#kontakt" className="bg-white/95 text-pizza-charcoal font-bold px-8 py-4 rounded-xl text-lg hover:bg-white hover:shadow-xl transition-all duration-200 active:scale-95">
              Bestellinfo
            </a>
          </div>
        </div>
      </section>

      {/* Info bar */}
      <section className="bg-pizza-red text-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="flex items-center justify-center gap-3">
            <Truck className="w-8 h-8 flex-shrink-0" />
            <div className="text-left">
              <p className="font-bold">Lieferung</p>
              <p className="text-sm text-white/80">innerhalb Ulms 30 Min.</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Clock className="w-8 h-8 flex-shrink-0" />
            <div className="text-left">
              <p className="font-bold">Täglich geöffnet</p>
              <p className="text-sm text-white/80">11:00 – 22:00 Uhr</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-3">
            <PizzaIcon className="w-8 h-8 flex-shrink-0" />
            <div className="text-left">
              <p className="font-bold">Steinofen</p>
              <p className="text-sm text-white/80">echte Holzofen-Qualität</p>
            </div>
          </div>
        </div>
      </section>

      {/* Menu */}
      <section id="menu" className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-10">
          <h2 className="text-4xl sm:text-5xl font-display font-bold text-pizza-charcoal mb-3">
            Unsere Speisekarte
          </h2>
          <p className="text-gray-500 text-lg">Wähle deine Lieblingspizza – in zwei Größen erhältlich</p>
        </div>

        <div className="mb-8 max-w-md mx-auto">
          <input
            type="text"
            placeholder="Pizza suchen..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full px-5 py-3 rounded-xl border-2 border-pizza-cream-dark bg-white focus:border-pizza-red focus:outline-none focus:ring-2 focus:ring-pizza-red/20 transition-all"
          />
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-pizza-red border-t-transparent" />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPizzas.map(pizza => (
              <PizzaCard key={pizza.id} pizza={pizza} toppings={toppings} />
            ))}
          </div>
        )}

        {!loading && filteredPizzas.length === 0 && (
          <p className="text-center text-gray-500 py-12">Keine Pizzen gefunden für „{search}".</p>
        )}
      </section>

      {/* About */}
      <section id="ueber-uns" className="bg-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-10 items-center">
          <div className="relative rounded-3xl overflow-hidden h-80 sm:h-96">
            <img
              src="https://images.pexels.com/photos/17626467/pexels-photo-17626467.jpeg?auto=compress&cs=tinysrgb&w=1200"
              alt="Pizzeria Innenraum"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h2 className="text-4xl font-display font-bold text-pizza-charcoal mb-4">Über uns</h2>
            <p className="text-gray-600 text-lg leading-relaxed mb-4">
              Die Ulmer Feuerstein Pizzeria ist seit über 25 Jahren ein Begriff in Ulm. Was 1998 als
              kleiner Familienbetrieb begann, ist heute die erste Adresse für authentische italienische
              Pizza in der Region.
            </p>
            <p className="text-gray-600 text-lg leading-relaxed mb-6">
              Unsere Pizzen werden nach original neapolitanischem Rezept zubereitet und im
              Holzsteinofen gebacken – für den unverwechselbaren Geschmack, den unsere Gäste lieben.
            </p>
            <div className="flex gap-6">
              <div>
                <p className="text-3xl font-display font-bold text-pizza-red">25+</p>
                <p className="text-sm text-gray-500">Jahre Erfahrung</p>
              </div>
              <div>
                <p className="text-3xl font-display font-bold text-pizza-red">12</p>
                <p className="text-sm text-gray-500">Pizza-Sorten</p>
              </div>
              <div>
                <p className="text-3xl font-display font-bold text-pizza-red">100%</p>
                <p className="text-sm text-gray-500">Steinofen</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact / Footer */}
      <footer id="kontakt" className="bg-pizza-charcoal text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid sm:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-10 h-10 bg-pizza-red rounded-full flex items-center justify-center">
                <Flame className="w-6 h-6 text-white" />
              </div>
              <div>
                <span className="font-display font-bold text-lg block leading-none">Ulmer Feuerstein</span>
                <span className="text-xs text-pizza-gold">Pizzeria</span>
              </div>
            </div>
            <p className="text-gray-400 text-sm">Echte italienische Pizza aus dem Holzsteinofen, seit 1998 in Ulm.</p>
          </div>

          <div>
            <h3 className="font-bold text-lg mb-4">Kontakt</h3>
            <ul className="space-y-2 text-gray-400 text-sm">
              <li className="flex items-center gap-2"><MapPin className="w-4 h-4 text-pizza-red" /> Frauenstraße 42, 89073 Ulm</li>
              <li className="flex items-center gap-2"><Phone className="w-4 h-4 text-pizza-red" /> 0731 1234567</li>
              <li className="flex items-center gap-2"><Clock className="w-4 h-4 text-pizza-red" /> Täglich 11:00 – 22:00 Uhr</li>
            </ul>
          </div>

          <div>
            <h3 className="font-bold text-lg mb-4">Bestellung</h3>
            <p className="text-gray-400 text-sm mb-3">
              Online bestellen und liefern lassen oder selbst abholen. Barzahlung bei Lieferung und Abholung.
            </p>
            <a href="#menu" className="inline-block bg-pizza-red text-white font-semibold px-5 py-2.5 rounded-xl hover:bg-pizza-red-dark transition-colors">
              Jetzt bestellen
            </a>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-10 pt-6 border-t border-white/10 text-center text-gray-500 text-sm">
          © 2026 Ulmer Feuerstein Pizzeria. Alle Rechte vorbehalten.
        </div>
      </footer>
    </div>
  )
}
