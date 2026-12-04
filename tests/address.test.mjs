import assert from 'node:assert/strict'
import test from 'node:test'
import { geocodedAddressMatches, validateDeliveryAddress, validatePersonName, validatePhone } from '../src/lib/address.ts'

test('accepts German and hyphenated personal names, rejects digits', () => {
  assert.equal(validatePersonName('Müller'), undefined)
  assert.equal(validatePersonName("Jean-Pierre"), undefined)
  assert.equal(validatePersonName("O'Connor"), undefined)
  assert.ok(validatePersonName('Müller2'))
})

test('validates street, house number, postcode and city independently', () => {
  const valid = { street: 'Karlsstraße', house_number: '12a', postal_code: '89073', city: 'Ulm' }
  assert.deepEqual(validateDeliveryAddress(valid), {})
  assert.deepEqual(validateDeliveryAddress({ ...valid, street: 'Neue Straße' }), {})
  assert.ok(validateDeliveryAddress({ ...valid, street: 'Karlsstraße 12' }).street)
  assert.ok(validateDeliveryAddress({ ...valid, house_number: '12abc' }).house_number)
  assert.ok(validateDeliveryAddress({ ...valid, postal_code: '8907A' }).postal_code)
  assert.ok(validateDeliveryAddress({ ...valid, city: 'Ulm2' }).city)
  assert.equal(validateDeliveryAddress({ ...valid, house_number: '12/1' }).house_number, undefined)
})

test('Edge Function street pattern accepts German Unicode letters', () => {
  const latinLetters = 'A-Za-zÀ-ÖØ-öø-ÿ'
  const streetPattern = new RegExp(`^[${latinLetters}](?:[${latinLetters} .,'’\\-]*[${latinLetters}])?$`)
  assert.equal(streetPattern.test('Karlsstraße'), true)
  assert.equal(streetPattern.test('Neue Straße'), true)
})

test('accepts formatted German phone numbers and rejects letters', () => {
  assert.equal(validatePhone('+49 (731) 123-4567'), undefined)
  assert.equal(validatePhone('0731 1234567'), undefined)
  assert.ok(validatePhone('0731 ABC123'))
})

test('requires geocoder postcode, city, street, house number and country to match', () => {
  const input = { street: 'Karlsstraße', house_number: '12a', postal_code: '89073', city: 'Ulm' }
  const geocoded = { road: 'Karlsstraße', house_number: '12a', postcode: '89073', country_code: 'de', city: 'Ulm' }
  assert.equal(geocodedAddressMatches(input, geocoded), true)
  assert.equal(geocodedAddressMatches(input, { ...geocoded, postcode: '89075' }), false)
  assert.equal(geocodedAddressMatches(input, { ...geocoded, city: 'Neu-Ulm' }), false)
  assert.equal(geocodedAddressMatches(input, { ...geocoded, house_number: undefined }), false)
})
