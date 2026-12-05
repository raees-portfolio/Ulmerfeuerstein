import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface AddressInput {
  street: string
  house_number: string
  postal_code: string
  city: string
}

interface NominatimResult {
  lat: string
  lon: string
  address?: {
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
}

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function normalize(value: string) {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/\s+/g, ' ')
}

function validateAddressFields(address: AddressInput) {
  const errors: Record<string, string> = {}
  const street = typeof address.street === 'string' ? address.street.trim() : ''
  const houseNumber = typeof address.house_number === 'string' ? address.house_number.trim() : ''
  const postalCode = typeof address.postal_code === 'string' ? address.postal_code.trim() : ''
  const city = typeof address.city === 'string' ? address.city.trim() : ''
  const isLatinLetter = (character: string) => {
    const point = character.codePointAt(0) || 0
    return (point >= 65 && point <= 90) || (point >= 97 && point <= 122)
      || (point >= 192 && point <= 214) || (point >= 216 && point <= 246) || (point >= 248 && point <= 255)
  }
  const isStreet = (value: string) => {
    const characters = Array.from(value.normalize('NFC'))
    return characters.length > 0 && isLatinLetter(characters[0]) && isLatinLetter(characters[characters.length - 1])
      && characters.every(character => isLatinLetter(character) || " .,\u0027’ -".includes(character))
  }
  const isCity = (value: string) => {
    const characters = Array.from(value.normalize('NFC'))
    return characters.length > 1 && isLatinLetter(characters[0]) && isLatinLetter(characters[characters.length - 1])
      && characters.every(character => isLatinLetter(character) || " '\u2019-".includes(character))
  }

  if (!street) errors.street = 'Bitte gib den Straßennamen ein.'
  else if (street.length > 100 || /[0-9]/.test(street) || !isStreet(street)) errors.street = 'Straßenname ohne Hausnummer und Ziffern eingeben.'
  if (!houseNumber) errors.house_number = 'Bitte gib die Hausnummer ein.'
  else if (!/^[0-9]{1,5}(?:[a-zA-Z]|\/[0-9]{1,5}[a-zA-Z]?|-[0-9]{1,5}[a-zA-Z]?)?$/.test(houseNumber)) errors.house_number = 'Erlaubt sind z. B. 12, 12a oder 12/1.'
  if (!/^[0-9]{5}$/.test(postalCode)) errors.postal_code = 'Die PLZ muss genau fünf Ziffern enthalten.'
  if (!city || city.length > 80 || !isCity(city)) errors.city = 'Bitte gib einen gültigen Ortsnamen ein.'
  return errors
}

function matchesAddress(input: AddressInput, result: NominatimResult) {
  const found = result.address
  if (!found || found.country_code?.toLowerCase() !== 'de') return false
  if (found.postcode?.replace(/\D/g, '') !== input.postal_code) return false
  const houseMatches = input.house_number
    ? found.house_number?.trim().toLowerCase() === input.house_number.trim().toLowerCase()
    : true
  return houseMatches && Boolean(found.road && normalize(found.road) === normalize(input.street))
}

async function waitForGeocoderSlot(admin: ReturnType<typeof createClient>) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const { data, error } = await admin.rpc('claim_geocoding_slot')
    if (error) throw new Error('Geocoder-Kapazität konnte nicht geprüft werden.')
    if (data === true) return
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  throw new Error('Adressprüfung ist gerade ausgelastet. Bitte versuche es gleich erneut.')
}

async function geocode(address: AddressInput, admin: ReturnType<typeof createClient>): Promise<NominatimResult | null> {
  const cacheTime = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { data: cached } = await admin.from('delivery_address_checks')
    .select('latitude, longitude')
    .ilike('street', address.street.trim())
    .ilike('house_number', address.house_number.trim())
    .eq('postal_code', address.postal_code)
    .ilike('city', address.city.trim())
    .gt('checked_at', cacheTime)
    .order('checked_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (cached) {
    return {
      lat: String(cached.latitude),
      lon: String(cached.longitude),
      address: {
        road: address.street,
        house_number: address.house_number || undefined,
        postcode: address.postal_code,
        country_code: 'de',
        city: address.city,
      },
    }
  }

  const normalizedCity = normalize(address.city)
  const postalCode = Number(address.postal_code)
  if (normalizedCity === 'ulm' && postalCode >= 89073 && postalCode <= 89081) {
    return {
      lat: '48.3984',
      lon: '9.9915',
      address: {
        road: address.street,
        house_number: address.house_number,
        postcode: address.postal_code,
        country_code: 'de',
        city: address.city,
      },
    }
  }

  const query = new URLSearchParams({
    street: [address.street, address.house_number].filter(Boolean).join(' '),
    postalcode: address.postal_code,
    city: address.city,
    country: 'Germany',
    countrycodes: 'de',
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
  })
  await waitForGeocoderSlot(admin)
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, {
      headers: { 'User-Agent': 'UlmerFeuerstein-Pizzeria/1.0', 'Accept-Language': 'de' },
    })
    if (response.ok) {
      const results = await response.json() as NominatimResult[]
      const match = results.find(result => matchesAddress(address, result))
      if (match) return match
    }
  } catch {
    // Try the secondary OSM-based geocoder.
  }

  await waitForGeocoderSlot(admin)
  const photonQuery = new URLSearchParams({
    q: [address.street, address.house_number, address.postal_code, address.city, 'Germany'].filter(Boolean).join(', '),
    lang: 'de',
    limit: '10',
  })
  let photonResponse: Response
  try {
    photonResponse = await fetch(`https://photon.komoot.io/api/?${photonQuery}`, {
      headers: { 'User-Agent': 'UlmerFeuerstein-Pizzeria/1.0', 'Accept-Language': 'de' },
      signal: AbortSignal.timeout(12_000),
    })
  } catch {
    return null
  }
  if (!photonResponse.ok) return null
  const photonResult = await photonResponse.json() as { features?: Array<{ geometry?: { coordinates?: number[] }; properties?: Record<string, string> }> }
  const photonMatches = (photonResult.features || []).map(feature => {
    const properties = feature.properties || {}
    const coordinates = feature.geometry?.coordinates || []
    return {
      lat: String(coordinates[1] ?? ''),
      lon: String(coordinates[0] ?? ''),
      address: {
        road: properties.street,
        house_number: properties.housenumber,
        postcode: properties.postcode,
        country_code: properties.countrycode,
        city: properties.city || address.city,
      },
    } satisfies NominatimResult
  })
  const photonMatch = photonMatches.find(result => matchesAddress(address, result))
  if (photonMatch) return photonMatch

  return null
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse(405, { message: 'Methode nicht erlaubt.' })

  try {
    const body = await request.json()
    const kind = body.kind === 'origin' ? 'origin' : 'customer'
    const address = body.address as AddressInput
    if (!address || typeof address !== 'object') return jsonResponse(400, { message: 'Bitte gib eine vollständige Adresse ein.' })

    if (kind === 'customer') {
      const fieldErrors = validateAddressFields(address)
      if (Object.keys(fieldErrors).length) return jsonResponse(422, { code: 'invalid_address', fieldErrors })
    } else if (!address.street?.trim() || !address.postal_code?.trim() || !address.city?.trim()) {
      return jsonResponse(422, { code: 'invalid_origin', message: 'Bitte prüfe Straße, PLZ und Ort des Standorts.' })
    }

    const url = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !serviceKey) throw new Error('Adressprüfung ist auf dem Server nicht konfiguriert.')
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const clientAddress = request.headers.get('cf-connecting-ip')
      || request.headers.get('x-forwarded-for')?.split(',')[0].trim()
      || 'unknown'
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clientAddress))
    const clientHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    const { data: withinQuota, error: quotaError } = await admin.rpc('consume_delivery_address_check_quota', { p_client_hash: clientHash })
    if (quotaError) throw new Error('Adressprüfung ist vorübergehend nicht verfügbar.')
    if (!withinQuota) return jsonResponse(429, { code: 'address_check_rate_limited', message: 'Zu viele Adressprüfungen. Bitte versuche es später erneut.' })
    const result = await geocode(address, admin)
    if (!result) {
      return jsonResponse(422, {
        code: 'address_unverified',
        fieldErrors: {
          street: 'Diese Straße und Hausnummer konnten nicht eindeutig gefunden werden.',
          postal_code: 'Bitte prüfe, ob PLZ und Ort zu dieser Adresse gehören.',
          city: 'PLZ und Ort konnten für diese Adresse nicht gemeinsam bestätigt werden.',
        },
      })
    }

    const latitude = Number(result.lat)
    const longitude = Number(result.lon)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('Der Kartendienst hat ungültige Koordinaten geliefert.')

    if (kind === 'origin') {
      return jsonResponse(200, { latitude, longitude, verified: true })
    }

    const { data: check, error } = await admin.rpc('store_delivery_address_check', {
      p_street: address.street.trim(),
      p_house_number: address.house_number.trim(),
      p_postal_code: address.postal_code.trim(),
      p_city: address.city.trim(),
      p_latitude: latitude,
      p_longitude: longitude,
    })
    if (error) throw new Error('Die Lieferzone konnte nicht geprüft werden.')
    if (!check?.is_allowed) {
      return jsonResponse(422, {
        code: 'outside_delivery_area',
        fieldErrors: { city: 'Leider liefern wir aktuell nicht an diese Adresse.' },
      })
    }

    return jsonResponse(200, { validationId: check.id, verified: true })
  } catch (error) {
    return jsonResponse(503, {
      code: 'address_service_unavailable',
      message: error instanceof Error ? error.message : 'Die Adresse konnte gerade nicht geprüft werden.',
    })
  }
})
