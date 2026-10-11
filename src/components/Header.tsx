import { Link } from 'react-router-dom'
import { ShoppingBag, Flame } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useState, useEffect } from 'react'

export default function Header() {
  const { itemCount } = useCart()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handler)
    return () => window.removeEventListener('scroll', handler)
  }, [])

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md shadow-md py-3'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-10 h-10 bg-pizza-red rounded-full flex items-center justify-center group-hover:rotate-12 transition-transform duration-300">
            <Flame className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className={`font-display font-bold text-lg sm:text-xl block leading-none transition-colors ${scrolled ? 'text-pizza-charcoal' : 'text-pizza-charcoal'}`}>
              Ulmer Feuerstein
            </span>
            <span className="text-xs text-pizza-red font-medium">Pizzeria</span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-4">
          <a href="#menu" className={`hidden sm:block font-medium transition-colors hover:text-pizza-red ${scrolled ? 'text-pizza-charcoal' : 'text-pizza-charcoal'}`}>
            Menü
          </a>
          <a href="#ueber-uns" className={`hidden sm:block font-medium transition-colors hover:text-pizza-red ${scrolled ? 'text-pizza-charcoal' : 'text-pizza-charcoal'}`}>
            Über uns
          </a>
          <a href="#kontakt" className={`hidden sm:block font-medium transition-colors hover:text-pizza-red ${scrolled ? 'text-pizza-charcoal' : 'text-pizza-charcoal'}`}>
            Kontakt
          </a>
          <Link
            to="/checkout"
            className="relative bg-pizza-red text-white px-4 py-2.5 rounded-xl font-semibold flex items-center gap-2 hover:bg-pizza-red-dark transition-all duration-200 active:scale-95"
          >
            <ShoppingBag className="w-5 h-5" />
            <span className="hidden sm:inline">Warenkorb</span>
            {itemCount > 0 && (
              <span className="absolute -top-2 -right-2 bg-pizza-green text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center animate-bounce-in">
                {itemCount}
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  )
}
