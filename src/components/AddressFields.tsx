import { AddressErrors, DeliveryAddress } from '../lib/address'

interface Props {
  address: DeliveryAddress
  errors: AddressErrors
  onChange: (field: keyof DeliveryAddress, value: string) => void
  idPrefix?: string
  required?: boolean
}

export default function AddressFields({ address, errors, onChange, idPrefix = 'address', required = true }: Props) {
  const field = (key: keyof DeliveryAddress, label: string, autocomplete: string, inputMode?: 'text' | 'numeric') => {
    const id = `${idPrefix}-${key}`
    return (
      <div>
        <label htmlFor={id} className="block text-sm font-medium text-gray-600 mb-1">{label}{required ? ' *' : ''}</label>
        <input
          id={id}
          value={address[key]}
          onChange={event => onChange(key, event.target.value)}
          autoComplete={autocomplete}
          inputMode={inputMode}
          maxLength={key === 'postal_code' ? 5 : undefined}
          aria-invalid={Boolean(errors[key])}
          aria-describedby={errors[key] ? `${id}-error` : undefined}
          className={`input-field ${errors[key] ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : ''}`}
          required={required}
        />
        {errors[key] && <p id={`${id}-error`} role="alert" className="text-xs text-red-700 mt-1">{errors[key]}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {field('street', 'Straße', 'address-line1')}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
        {field('house_number', 'Hausnummer', 'address-line2')}
        {field('postal_code', 'Postleitzahl', 'postal-code', 'numeric')}
      </div>
      {field('city', 'Ort', 'address-level2')}
    </div>
  )
}
