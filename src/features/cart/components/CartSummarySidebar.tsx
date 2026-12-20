import PermissionAction from '../../../components/auth/PermissionAction'
import { formatVnd } from '../../../data/format'
import { STORE } from '../../../config/store'

interface CartSummarySidebarProps {
  itemCount: number
  subtotal: number
  total: number
  hasUnavailableItem?: boolean
  onCheckout: () => void
}

export default function CartSummarySidebar({
  itemCount,
  subtotal,
  total,
  hasUnavailableItem,
  onCheckout,
}: CartSummarySidebarProps) {
  return (
    <div className="lg:col-span-4 space-y-5">
      <div className="bg-white border border-brand-dark/10 p-6 space-y-5">
        <h2 className="text-base font-helvetica-neue tracking-tight text-brand-dark pb-3 border-b border-brand-dark/10">
          <span>Tóm tắt đơn hàng</span>
        </h2>
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between text-brand-dark/60">
            <span>Tạm tính ({itemCount} sản phẩm):</span>
            <span className="text-brand-dark text-sm tracking-tight">{formatVnd(subtotal)}</span>
          </div>

          <div className="flex items-center justify-between text-brand-dark/60">
            <span>Phí giao hàng tận vườn:</span>
            <span className="text-brand-green tracking-wide">Miễn phí</span>
          </div>
          <div className="flex items-center justify-between text-brand-dark/60">
            <span>Thuế VAT (Hóa đơn đỏ điện tử):</span>
            <span className="text-brand-dark/45">Đã bao gồm</span>
          </div>
        </div>
        <div className="pt-4 border-t border-brand-dark/10 flex items-end justify-between">
          <div className="text-brand-dark text-sm">Tổng tiền:</div>
          <div className="text-right">
            <div className="text-xl font-helvetica-neue tracking-tight text-brand-dark leading-none">
              {formatVnd(total)}
            </div>
          </div>
        </div>
        <PermissionAction codes={["MY_ORDERS.CHECKOUT"]}><button
          onClick={onCheckout}
          disabled={hasUnavailableItem}
          className={`w-full py-3.5 px-4 rounded-full tracking-wide text-sm transition-colors flex items-center justify-center gap-2 group ${
            hasUnavailableItem
              ? 'bg-brand-dark/20 text-white cursor-not-allowed'
              : 'bg-brand-dark text-white hover:bg-brand-green'
          }`}
        >
          <span>Tiến hành đặt hàng &amp; thanh toán</span>
          <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
            arrow_forward
          </span>
        </button></PermissionAction>
        <div className="p-3.5 bg-brand-light border border-brand-dark/10 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-brand-dark">
            <span className="material-symbols-outlined text-brand-dark/60 text-[18px]">credit_score</span>
            <span>Hỗ trợ Sổ nợ AgriCredit</span>
          </div>
          <p className="text-[11px] text-brand-dark/55 leading-relaxed pl-6.5">
            Bác chọn trả cuối tháng, trả góp hoặc trả cuối vụ. Hãy xem lịch trả và tiền lãi từng kỳ trước khi đặt đơn.
          </p>
          <div className="flex items-center gap-2 pt-1 border-t border-brand-dark/10 text-[11px] text-brand-dark/45">
            <span className="material-symbols-outlined text-[15px] text-brand-green">verified</span>
            <span>Thanh toán online qua payOS (VietQR) hoặc mua chịu khi được cấp hạn mức</span>
          </div>
        </div>
      </div>
      <div className="bg-white border border-brand-dark/10 p-4 text-xs flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-full bg-brand-light text-brand-dark/70 flex items-center justify-center flex-shrink-0 border border-brand-dark/10">
          <span className="material-symbols-outlined text-[20px]">support_agent</span>
        </div>
        <div className="flex-1">
          <div className="font-helvetica-neue tracking-tight text-brand-dark">
            Kỹ sư tư vấn liều lượng &amp; phối trộn
          </div>
          <div className="text-brand-dark/45 text-[11px]">
            Kiểm tra đơn thuốc bảo vệ thực vật trước khi giao
          </div>
        </div>
        <a
          className="text-brand-dark hover:text-brand-green text-sm tracking-tight transition-colors flex-shrink-0"
          href={STORE.phoneHref}
        >
          {STORE.phone}
        </a>
      </div>
    </div>
  )
}
