import { useEffect, useState } from 'react'
import { profileApi } from '../../api/profileApi'
import type { PickupAddress } from '../../api/returnsApi'
import type { AddressResponse, DeliveryAddressResponse } from '../../api/types'
import { usePermissions } from '../../context/PermissionContext'

const message = (e: unknown, fallback: string) => e instanceof Error ? e.message : fallback

/** A typed pickup address, prefilled from the order's delivery address. */
export const pickupAddressFrom = (d: DeliveryAddressResponse | null | undefined): PickupAddress => ({
  recipientName: d?.recipientName ?? '', recipientPhone: d?.recipientPhone ?? '', addressLine: d?.addressLine ?? '', province: d?.province ?? '',
  ward: d?.ward ?? '', district: d?.district ?? '', latitude: d?.latitude, longitude: d?.longitude,
})

/** What is missing from the pickup address, in words; null when an address-book entry is chosen or the typed one is complete. */
export function pickupAddressProblem(addressId: string, address: PickupAddress): string | null {
  if (addressId) return null
  if (![address.recipientName, address.recipientPhone, address.addressLine, address.province].every(v => v.trim())) return 'Nhập đủ tên, số điện thoại và địa chỉ lấy hàng.'
  if (!/^(?:0[35789]\d{8}|\+84[35789]\d{8})$/.test(address.recipientPhone.trim())) return 'Số điện thoại lấy hàng chưa hợp lệ.'
  return null
}

/**
 * The Farmer's address book while [active] (a form that collects goods at home is open). Starts on the default address;
 * an empty id means "type another address".
 */
export function usePickupAddresses(active: boolean) {
  const { hasPermission } = usePermissions()
  const canReadProfile = hasPermission('MY_PROFILE.READ')
  const [addresses, setAddresses] = useState<AddressResponse[]>([]), [addressId, setAddressId] = useState('')
  const [error, setError] = useState(''), [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!active || !canReadProfile) return
    let live = true
    setLoading(true); setError('')
    profileApi.getAddresses().then(rows => {
      if (!live) return
      setAddresses(rows)
      setAddressId(previous => rows.some(a => a.id === previous) ? previous : rows.find(a => a.isDefault)?.id || rows[0]?.id || '')
    }).catch(e => { if (live) { setAddresses([]); setAddressId(''); setError(message(e, 'Không tải được sổ địa chỉ. Bạn có thể nhập địa chỉ bên dưới.')) } })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [active, canReadProfile])
  return { addresses, addressId, setAddressId, error, loading }
}
