export interface Pizza {
  id: string
  name: string
  description: string
  ingredients: string
  image_url: string
  price_26: number
  price_32: number
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Topping {
  id: string
  name: string
  price: number
  is_active: boolean
  sort_order: number
}

export interface CartItem {
  id: string
  pizza_id: string
  pizza_name: string
  pizza_image_url: string
  size: '26cm' | '32cm'
  quantity: number
  unit_price: number
  toppings: { name: string; price: number }[]
  line_total: number
}

export interface OrderItemData {
  pizza_name: string
  pizza_image_url: string
  size: string
  quantity: number
  unit_price: number
  toppings: { name: string; price: number }[]
  line_total: number
}

export interface Order {
  id: string
  order_number: number
  customer_name: string
  phone: string
  address: string | null
  type: 'lieferung' | 'abholung'
  notes: string | null
  status: OrderStatus
  total: number
  created_at: string
  updated_at: string
  order_items?: OrderItem[]
}

export interface OrderItem {
  id: string
  order_id: string
  pizza_name: string
  pizza_image_url: string | null
  size: string
  quantity: number
  unit_price: number
  toppings: { name: string; price: number }[]
  line_total: number
}

export type OrderStatus =
  | 'neu'
  | 'in_zubereitung'
  | 'im_ofen'
  | 'unterwegs'
  | 'abgeschlossen'
  | 'storniert'

export const STATUS_LABELS: Record<OrderStatus, string> = {
  neu: 'Neu',
  in_zubereitung: 'In Zubereitung',
  im_ofen: 'Im Ofen',
  unterwegs: 'Unterwegs',
  abgeschlossen: 'Abgeschlossen',
  storniert: 'Storniert',
}

export const STATUS_COLORS: Record<OrderStatus, string> = {
  neu: 'bg-blue-100 text-blue-700 border-blue-300',
  in_zubereitung: 'bg-amber-100 text-amber-700 border-amber-300',
  im_ofen: 'bg-orange-100 text-orange-700 border-orange-300',
  unterwegs: 'bg-purple-100 text-purple-700 border-purple-300',
  abgeschlossen: 'bg-green-100 text-green-700 border-green-300',
  storniert: 'bg-red-100 text-red-700 border-red-300',
}

export const STATUS_FLOW: OrderStatus[] = [
  'neu',
  'in_zubereitung',
  'im_ofen',
  'unterwegs',
  'abgeschlossen',
]
