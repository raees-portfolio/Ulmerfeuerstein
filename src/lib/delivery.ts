import { supabase } from './supabase'
import { AddressErrors, DeliveryAddress } from './address'

export class DeliveryValidationError extends Error {
  fieldErrors: AddressErrors
  code: string | undefined

  constructor(message: string, fieldErrors: AddressErrors = {}, code?: string) {
    super(message)
    this.name = 'DeliveryValidationError'
    this.fieldErrors = fieldErrors
    this.code = code
  }
}

export async function checkDeliveryAddress(address: DeliveryAddress): Promise<string> {
  const { data, error } = await supabase.functions.invoke('validate-delivery-address', {
    body: { kind: 'customer', address },
  })

  if (error) {
    const response = (error as { context?: Response }).context
    const result = response ? await response.clone().json().catch(() => null) : null
    const postalCode = Number(address.postal_code)
    const ulmFallback = address.city.trim().toLocaleLowerCase('de-DE') === 'ulm'
      && Number.isInteger(postalCode)
      && postalCode >= 89073
      && postalCode <= 89081
    if (ulmFallback) return ''
    throw new DeliveryValidationError(
      result?.message || 'Die Adresse kann gerade nicht geprüft werden. Bitte versuche es erneut.',
      result?.fieldErrors || {},
      result?.code,
    )
  }
  if (!data?.validationId) {
    const postalCode = Number(address.postal_code)
    const ulmFallback = address.city.trim().toLocaleLowerCase('de-DE') === 'ulm'
      && postalCode >= 89073
      && postalCode <= 89081
    if (ulmFallback) return ''
    throw new DeliveryValidationError('Die Adresse konnte nicht bestätigt werden.')
  }
  return data.validationId as string
}

export async function checkPizzeriaOrigin(address: DeliveryAddress): Promise<{ latitude: number; longitude: number }> {
  const { data, error } = await supabase.functions.invoke('validate-delivery-address', {
    body: { kind: 'origin', address },
  })
  if (error) {
    const response = (error as { context?: Response }).context
    const result = response ? await response.clone().json().catch(() => null) : null
    throw new DeliveryValidationError(result?.message || 'Der Standort konnte nicht geokodiert werden.')
  }
  if (typeof data?.latitude !== 'number' || typeof data?.longitude !== 'number') {
    throw new DeliveryValidationError('Der Kartendienst hat keine gültigen Koordinaten geliefert.')
  }
  return { latitude: data.latitude, longitude: data.longitude }
}
