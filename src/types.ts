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

export interface MenuCategory {
  id: string
  name: string
  slug: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface MenuItemVariant {
  id: string
  menu_item_id: string
  name: string
  price: number
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface MenuItem {
  id: string
  category_id: string
  legacy_pizza_id: string | null
  name: string
  description: string
  ingredients: string
  image_url: string
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
  menu_categories?: Pick<MenuCategory, 'name' | 'slug'> | null
  menu_item_variants: MenuItemVariant[]
}

export interface CartItem {
  id: string
  menu_item_id?: string
  variant_id?: string
  category_name?: string
  pizza_name: string
  pizza_image_url: string
  size: string
  quantity: number
  unit_price: number
  toppings: { id?: string; name: string; price: number }[]
  line_total: number
}

export interface OrderItemData {
  menu_item_id: string
  variant_id: string
  pizza_name: string
  pizza_image_url: string
  category_name: string
  size: string
  quantity: number
  unit_price: number
  toppings: { id: string; name: string; price: number }[]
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
  user_id?: string | null
  address_street?: string | null
  address_house_number?: string | null
  postal_code?: string | null
  city?: string | null
  delivery_time?: string | null
  delivery_instructions?: string | null
  order_items?: OrderItem[]
}

export interface OrderItem {
  id: string
  order_id: string
  menu_item_id?: string | null
  variant_id?: string | null
  pizza_name: string
  pizza_image_url: string | null
  category_name: string
  size: string
  quantity: number
  unit_price: number
  toppings: { id?: string; name: string; price: number }[]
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

export type LoyaltyRuleType = 'orders' | 'spend' | 'item'

export interface LoyaltyProgram {
  id: string
  name: string
  description: string
  reward_description: string
  rule_type: LoyaltyRuleType
  target_value: number
  target_item_name: string
  stamp_goal: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LoyaltyProgress {
  user_id: string
  program_id: string
  current_stamps: number
  updated_at: string
  loyalty_programs?: LoyaltyProgram
}

export interface LoyaltyCard {
  id: string
  user_id: string
  card_code: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LoyaltyVoucher {
  id: string
  code: string
  reward_description: string
  status: 'available' | 'reserved' | 'used' | 'cancelled'
  expires_at: string | null
  used_at: string | null
  created_at: string
}
