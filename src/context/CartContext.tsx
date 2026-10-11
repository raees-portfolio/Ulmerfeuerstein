import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { CartItem, Pizza, Topping } from '../types'

interface CartContextValue {
  items: CartItem[]
  addItem: (pizza: Pizza, size: '26cm' | '32cm', toppings: Topping[], quantity: number) => void
  removeItem: (id: string) => void
  updateQuantity: (id: string, quantity: number) => void
  clearCart: () => void
  total: number
  itemCount: number
}

const CartContext = createContext<CartContextValue | null>(null)

const STORAGE_KEY = 'feuerstein_cart'

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch (e) {
      console.error(e)
    }
  }, [items])

  const addItem = (pizza: Pizza, size: '26cm' | '32cm', selectedToppings: Topping[], quantity: number) => {
    // Sicherer Fallback für Preise
    const unitPrice = Number(
      size === '26cm' 
        ? (pizza.price_26 ?? pizza.price ?? 0) 
        : (pizza.price_32 ?? pizza.price ?? 0)
    )
    const toppingsTotal = selectedToppings.reduce((sum, t) => sum + Number(t.price ?? 0), 0)
    const lineTotal = (unitPrice + toppingsTotal) * quantity

    const newItem: CartItem = {
      id: `${pizza.id}-${size}-${Date.now()}-${Math.random()}`,
      pizza_id: pizza.id,
      pizza_name: pizza.name,
      pizza_image_url: pizza.image_url,
      size,
      quantity,
      unit_price: unitPrice,
      toppings: selectedToppings.map(t => ({ name: t.name, price: Number(t.price ?? 0) })),
      line_total: lineTotal,
    }

    setItems(prev => [...prev, newItem])
  }

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(item => item.id !== id))
  }

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity < 1) return
    setItems(prev =>
      prev.map(item => {
        if (item.id === id) {
          const toppingsTotal = (item.toppings || []).reduce((sum, t) => sum + Number(t.price ?? 0), 0)
          const basePrice = Number(item.unit_price ?? 0)
          return {
            ...item,
            quantity,
            line_total: (basePrice + toppingsTotal) * quantity,
          }
        }
        return item
      })
    )
  }

  const clearCart = () => setItems([])

  const total = items.reduce((sum, item) => sum + Number(item.line_total ?? 0), 0)
  const itemCount = items.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0)

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, updateQuantity, clearCart, total, itemCount }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}