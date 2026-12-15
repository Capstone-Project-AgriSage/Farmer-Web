import { STORE } from '../../../config/store'

// Online orders are always delivered by the store: there is no choice of carrier, no express fee and no promised time slot in
// the API (the order total is the sum of its lines), so this step only explains what happens next.
export default function ShippingMethodSelector() {
  return (
    <section className="flex items-start gap-3 rounded-lg bg-brand-light px-4 py-3 text-brand-dark">
      <span className="material-symbols-outlined text-brand-green" aria-hidden="true">local_shipping</span>
      <div>
        <h2 className="text-sm font-medium">2. {STORE.shortName} giao tận nơi miễn phí</h2>
        <p className="mt-1 text-sm text-brand-dark/75">
          Đại lý sẽ xác nhận đơn và liên hệ hẹn lịch giao. Bác theo dõi từng chuyến trong mục Đơn hàng.
        </p>
      </div>
    </section>
  )
}
