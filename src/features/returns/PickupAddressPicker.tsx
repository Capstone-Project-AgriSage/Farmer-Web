import type { Dispatch, SetStateAction } from 'react'
import type { PickupAddress } from '../../api/returnsApi'
import type { AddressResponse, DeliveryAddressResponse } from '../../api/types'

const field = 'w-full rounded-xl border border-brand-dark/20 px-3 py-2'
const addressText = (a: DeliveryAddressResponse) => [a.addressLine, a.ward, a.district, a.province].filter(Boolean).join(', ')

/**
 * Where the store collects goods (a return pickup, or an exchange at home): an address-book entry, or a typed address.
 * Editing the typed address drops the coordinates that came with the order's address.
 */
export default function PickupAddressPicker({ addresses, addressId, onAddressId, address, setAddress, loading, error, title = 'Địa chỉ lấy hàng', nameLabel = 'Người giao hàng trả', hint }: {
  addresses: AddressResponse[]; addressId: string; onAddressId: (id: string) => void
  address: PickupAddress; setAddress: Dispatch<SetStateAction<PickupAddress>>
  loading: boolean; error: string; title?: string; nameLabel?: string; hint?: string
}) {
  return <>
    <h3 className="font-medium">{title}</h3>
    {loading && <p role="status" className="text-sm">Đang tải sổ địa chỉ…</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error} Bạn có thể nhập địa chỉ bên dưới.</p>}
    {addresses.length > 0 && <label className="block space-y-1 text-sm"><span>Chọn địa chỉ lấy hàng</span><select className={field} value={addressId} onChange={e => onAddressId(e.target.value)}><option value="">Nhập địa chỉ khác</option>{addresses.map(a => <option key={a.id} value={a.id}>{a.recipientName} · {addressText(a)}</option>)}</select></label>}
    {addressId ? <p className="text-sm">{addresses.find(a => a.id === addressId)?.recipientPhone}</p> : <div className="grid gap-3 sm:grid-cols-2">{([
      ['recipientName', nameLabel, 150, true], ['recipientPhone', 'Số điện thoại lấy hàng', 20, true], ['addressLine', 'Số nhà, đường, ấp', 500, true], ['province', 'Tỉnh/thành phố', 150, true], ['district', 'Quận/huyện', 150, false], ['ward', 'Phường/xã', 150, false],
    ] as const).map(([key, label, maxLength, required]) => <label key={key} className="block space-y-1 text-sm"><span>{label}{required && ' *'}</span><input className={field} type={key === 'recipientPhone' ? 'tel' : 'text'} required={required} maxLength={maxLength} value={address[key] ?? ''} onChange={e => setAddress(prev => ({ ...prev, [key]: e.target.value, ...(key === 'addressLine' || key === 'province' || key === 'district' || key === 'ward' ? { latitude: null, longitude: null } : {}) }))} /></label>)}</div>}
    {hint && <p className="text-xs text-text-secondary">{hint}</p>}
  </>
}
