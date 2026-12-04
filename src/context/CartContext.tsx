import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { CartItem, MenuItem, MenuItemVariant, Topping } from '../types'

interface CartContextValue {
  items: CartItem[]
  addItem: (item: MenuItem, variant: MenuItemVariant, toppings: Topping[], quantity: number) => void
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const addItem = (item: MenuItem, variant: MenuItemVariant, selectedToppings: Topping[], quantity: number) => {
    const unitPrice = Number(variant.price)
    const toppingsTotal = selectedToppings.reduce((sum, topping) => sum + Number(topping.price), 0)
    const lineTotal = Math.round((unitPrice + toppingsTotal) * 100) * quantity / 100

    const newItem: CartItem = {
      id: `${item.id}-${variant.id}-${Date.now()}-${Math.random()}`,
      menu_item_id: item.id,
      variant_id: variant.id,
      category_name: item.menu_categories?.name || 'Gericht',
      pizza_name: item.name,
      pizza_image_url: item.image_url,
      size: variant.name,
      quantity,
      unit_price: unitPrice,
      toppings: selectedToppings.map(topping => ({ id: topping.id, name: topping.name, price: Number(topping.price) })),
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
          const toppingsTotal = item.toppings.reduce((sum, t) => sum + t.price, 0)
          return {
            ...item,
            quantity,
            line_total: Math.round((item.unit_price + toppingsTotal) * 100) * quantity / 100,
          }
        }
        return item
      })
    )
  }

  const clearCart = () => setItems([])

  const total = items.reduce((sum, item) => sum + item.line_total, 0)
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)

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
