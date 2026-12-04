export interface DeliveryAddress {
  street: string
  house_number: string
  postal_code: string
  city: string
}

export type AddressField = 'first_name' | 'last_name' | 'phone' | keyof DeliveryAddress
export type AddressErrors = Partial<Record<AddressField, string>>

export interface GeocodedAddress {
  road?: string
  house_number?: string
  postcode?: string
  country_code?: string
  city?: string
  town?: string
  village?: string
  municipality?: string
  city_district?: string
  borough?: string
  suburb?: string
  hamlet?: string
}

const personNamePattern = /^[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*$/u
const streetPattern = /^[A-Za-zÄÖÜäöüßẞ](?:[A-Za-zÄÖÜäöüßẞ .,'’\-]*[A-Za-zÄÖÜäöüßẞ])?$/
const houseNumberPattern = /^[0-9]{1,5}(?:[a-zA-Z]|\/[0-9]{1,5}[a-zA-Z]?|-[0-9]{1,5}[a-zA-Z]?)?$/
const cityPattern = /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u
const phonePattern = /^\+?[0-9() /-]+$/

function normalizeLatinLetters(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
}

export function validatePersonName(value: string): string | undefined {
  const name = value.trim()
  if (!name) return 'Dieses Feld ist erforderlich.'
  if (name.length > 60 || !personNamePattern.test(name)) return 'Nur Buchstaben, Bindestriche und Apostrophe sind erlaubt.'
  return undefined
}

export function validatePhone(value: string): string | undefined {
  const phone = value.trim()
  const digits = phone.replace(/\D/g, '').length
  if (!phone) return 'Bitte gib eine Telefonnummer ein.'
  if (phone.length > 24 || !phonePattern.test(phone) || (phone.match(/\+/g) || []).length > 1 || (phone.includes('+') && !phone.startsWith('+')) || digits < 7 || digits > 15) {
    return 'Bitte gib eine gültige Telefonnummer mit 7 bis 15 Ziffern ein.'
  }
  return undefined
}

export function validateDeliveryAddress(address: DeliveryAddress): AddressErrors {
  const errors: AddressErrors = {}
  const street = address.street.trim()
  const houseNumber = address.house_number.trim()
  const postalCode = address.postal_code.trim()
  const city = address.city.trim()

  if (!street) errors.street = 'Bitte gib den Straßennamen ein.'
  else if (street.length > 100 || !streetPattern.test(normalizeLatinLetters(street)) || /[0-9]/.test(street)) errors.street = 'Straßenname ohne Hausnummer und Ziffern eingeben.'

  if (!houseNumber) errors.house_number = 'Bitte gib die Hausnummer ein.'
  else if (!houseNumberPattern.test(houseNumber)) errors.house_number = 'Erlaubt sind z. B. 12, 12a oder 12/1.'

  if (!postalCode) errors.postal_code = 'Bitte gib die Postleitzahl ein.'
  else if (!/^[0-9]{5}$/.test(postalCode)) errors.postal_code = 'Die PLZ muss genau fünf Ziffern enthalten.'

  if (!city) errors.city = 'Bitte gib den Ort ein.'
  else if (city.length > 80 || !cityPattern.test(city)) errors.city = 'Bitte gib einen gültigen Ortsnamen ein.'

  return errors
}

function normalizePlace(value: string): string {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('de-DE')
    .replace(/ß/g, 'ss').replace(/\bstr\.?\b/g, 'strasse').replace(/\s+/g, ' ')
}

export function geocodedAddressMatches(input: DeliveryAddress, result: GeocodedAddress): boolean {
  const resultHouseNumber = result.house_number?.trim().toLocaleLowerCase('de-DE')
  const cityValues = [result.city, result.town, result.village, result.municipality, result.city_district, result.borough, result.suburb, result.hamlet]
    .filter((value): value is string => Boolean(value))

  return result.country_code?.toLowerCase() === 'de'
    && result.postcode?.replace(/\D/g, '') === input.postal_code.trim()
    && (!input.house_number.trim() || resultHouseNumber === input.house_number.trim().toLocaleLowerCase('de-DE'))
    && Boolean(result.road && normalizePlace(result.road) === normalizePlace(input.street))
    && cityValues.some(value => normalizePlace(value) === normalizePlace(input.city))
}
