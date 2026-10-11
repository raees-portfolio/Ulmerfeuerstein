import { useState } from 'react'
import { Plus, X, Check } from 'lucide-react'
import { Pizza, Topping } from '../types'
import { useCart } from '../context/CartContext'

interface Props {
  pizza: Pizza
  toppings: Topping[]
}

export default function PizzaCard({ pizza, toppings }: Props) {
  const [selected, setSelected] = useState(false)
  const [size, setSize] = useState<'26cm' | '32cm'>('26cm')
  const [quantity, setQuantity] = useState(1)
  const [selectedToppings, setSelectedToppings] = useState<Topping[]>([])
  const [added, setAdded] = useState(false)
  const { addItem } = useCart()

  const handleAddTopping = (topping: Topping) => {
    setSelectedToppings(prev =>
      prev.find(t => t.id === topping.id)
        ? prev.filter(t => t.id !== topping.id)
        : [...prev, topping]
    )
  }

 const handleAddToCart = () => {
    // Sicherer Preis-Fallback für die gewählte Größe
    const basePrice = Number(
      size === '26cm' 
        ? (pizza.price_26 ?? pizza.price ?? 0) 
        : (pizza.price_32 ?? pizza.price ?? 0)
    )
    const toppingsTotal = selectedToppings.reduce((sum, t) => sum + Number(t.price ?? 0), 0)
    const unitPrice = basePrice + toppingsTotal

    // Übergabe inklusive berechnetem Preis an den Warenkorb
    addItem(pizza, size, selectedToppings, quantity, unitPrice)

    setAdded(true)
    setTimeout(() => {
      setAdded(false)
      setSelected(false)
      setSelectedToppings([])
      setQuantity(1)
      setSize('26cm')
    }, 1200)
  }

  const currentPrice = Number(size === '26cm' ? (pizza.price_26 ?? pizza.price ?? 0) : (pizza.price_32 ?? pizza.price ?? 0))
  const toppingsTotal = selectedToppings.reduce((sum, t) => sum + Number(t.price ?? 0), 0)
  const total = (currentPrice + toppingsTotal) * quantity

  return (
    <>
      <div className="card group hover:shadow-xl hover:-translate-y-1 cursor-pointer" onClick={() => setSelected(true)}>
        <div className="relative aspect-square overflow-hidden">
          <img
            src={pizza.image_url}
            alt={pizza.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
            <div>
              <h3 className="text-white font-display font-bold text-xl drop-shadow-lg">{pizza.name}</h3>
            </div>
          </div>
          <div className="absolute top-3 right-3 bg-white/95 backdrop-blur rounded-lg px-3 py-1.5 shadow-md">
            <span className="text-pizza-red font-bold text-lg">{Number(pizza.price ?? pizza.price_medium ?? 0).toFixed(2).replace('.', ',')} €</span>
            <span className="text-xs text-gray-500 ml-1">ab</span>
          </div>
        </div>
        <div className="p-4">
          <p className="text-sm text-gray-600 line-clamp-2 mb-2">{pizza.description}</p>
          <p className="text-xs text-gray-400 line-clamp-1">{pizza.ingredients}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs font-medium text-pizza-green">
              26cm {Number(pizza.price_26 ?? pizza.price ?? 0).toFixed(2).replace('.', ',')}€ · 32cm {Number(pizza.price_32 ?? pizza.price ?? 0).toFixed(2).replace('.', ',')}€
            </span>
            <button className="bg-pizza-red text-white rounded-lg p-2 hover:bg-pizza-red-dark transition-all active:scale-90 group-hover:scale-110">
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
          onClick={(e) => { if (e.target === e.currentTarget) setSelected(false) }}
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto animate-slide-up">
            <div className="relative h-48 sm:h-56 overflow-hidden rounded-t-3xl sm:rounded-t-3xl">
              <img src={pizza.image_url} alt={pizza.name} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
              <button
                onClick={() => setSelected(false)}
                className="absolute top-4 right-4 bg-white/90 rounded-full p-2 hover:bg-white transition-colors"
              >
                <X className="w-5 h-5 text-pizza-charcoal" />
              </button>
              <div className="absolute bottom-4 left-4 right-4">
                <h2 className="text-white font-display font-bold text-2xl drop-shadow-lg">{pizza.name}</h2>
                <p className="text-white/90 text-sm">{pizza.description}</p>
              </div>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <p className="text-sm text-gray-500 mb-1">Zutaten</p>
                <p className="text-sm text-pizza-charcoal">{pizza.ingredients}</p>
              </div>

              <div>
                <p className="font-semibold mb-2">Größe wählen</p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setSize('26cm')}
                    className={`rounded-xl border-2 p-4 text-center transition-all ${
                      size === '26cm'
                        ? 'border-pizza-red bg-pizza-red/5'
                        : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <span className="block font-bold text-lg">26 cm</span>
                    <span className="text-pizza-red font-semibold">{Number(pizza.price_26 ?? pizza.price ?? 0).toFixed(2).replace('.', ',')}€</span>
                  </button>
                  <button
                    onClick={() => setSize('32cm')}
                    className={`rounded-xl border-2 p-4 text-center transition-all ${
                      size === '32cm'
                        ? 'border-pizza-red bg-pizza-red/5'
                        : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <span className="block font-bold text-lg">32 cm</span>
                    <span className="text-pizza-red font-semibold">{Number(pizza.price_32 ?? pizza.price ?? 0).toFixed(2).replace('.', ',')}€</span>
                  </button>
                </div>
              </div>

              <div>
                <p className="font-semibold mb-2">Extra Beläge</p>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {toppings.map(t => {
                    const isSelected = selectedToppings.find(st => st.id === t.id)
                    return (
                      <button
                        key={t.id}
                        onClick={() => handleAddTopping(t)}
                        className={`flex items-center justify-between rounded-lg border-2 px-3 py-2 text-sm transition-all ${
                          isSelected
                            ? 'border-pizza-green bg-pizza-green/5'
                            : 'border-pizza-cream-dark hover:border-pizza-green/50'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {isSelected && <Check className="w-4 h-4 text-pizza-green" />}
                          {t.name}
                        </span>
                        <span className="text-gray-500 text-xs">+{Number(t.price ?? 0).toFixed(2).replace('.', ',')}€</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="font-semibold mb-2">Menge</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="w-10 h-10 rounded-xl border-2 border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors text-xl font-bold"
                  >
                    −
                  </button>
                  <span className="text-xl font-bold w-10 text-center">{quantity}</span>
                  <button
                    onClick={() => setQuantity(q => q + 1)}
                    className="w-10 h-10 rounded-xl border-2 border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors text-xl font-bold"
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                onClick={handleAddToCart}
                disabled={added}
                className={`w-full py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 transition-all duration-300 active:scale-95 ${
                  added ? 'bg-pizza-green text-white' : 'bg-pizza-red text-white hover:bg-pizza-red-dark hover:shadow-lg'
                }`}
              >
                {added ? (
                  <>
                    <Check className="w-5 h-5" /> Hinzugefügt!
                  </>
                ) : (
                  <>
                    <Plus className="w-5 h-5" /> In den Warenkorb · {Number(total ?? 0).toFixed(2).replace('.', ',')}€
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}