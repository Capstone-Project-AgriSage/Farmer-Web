import CartReadStatus from '../cart/components/CartReadStatus'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CheckoutRequest, CreditPlanChoice } from '../../api/types'
import { useAuth } from '../../context/AuthContext'
import { ordersApi } from '../../api/ordersApi'
import { startPayosPayment } from './payos'
import { ApiError, describeApiError } from '../../api/client'
import { useCart } from '../../context/CartContext'
import { isShortOfStock } from '../../api/types'
import { usePermissions } from '../../context/PermissionContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import CheckoutStepper from './components/CheckoutStepper'
import AddressForm, {
  addressFormDefaults,
  validateAddressForm,
  type AddressFormErrors,
  type AddressFormValues,
} from './components/AddressForm'
import ShippingMethodSelector from './components/ShippingMethodSelector'
import PaymentMethodSelector, { type PaymentMethod } from './components/PaymentMethodSelector'
import OrderSummarySidebar from './components/OrderSummarySidebar'


export default function CheckoutPage() {
  const { items, subtotal, refreshCart, isLoading, loadFailed } = useCart()
  const { hasPermission } = usePermissions()
  const navigate = useNavigate()
  useDocumentTitle('Thanh toán đơn hàng')

  const { farmer } = useAuth()
  const submitting = useRef(false)
  const [address, setAddress] = useState<AddressFormValues>(() => ({
    ...addressFormDefaults,
    recipientName: farmer.name,
    phone: farmer.phone,
  }))
  const [addressErrors, setAddressErrors] = useState<AddressFormErrors>({})
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('payos')
  const [creditPlan, setCreditPlan] = useState<CreditPlanChoice | null>(null)
  const [quoteVersion, setQuoteVersion] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const addressFormRef = useRef<HTMLDivElement>(null)

  // The API has no shipping fee: the order total is the sum of its lines, and the store delivers online orders for free.
  const shippingFee = 0
  const total = subtotal + shippingFee
  // The server refuses a line it cannot sell or that the stock cannot cover (2026-12-06): fix the cart first.
  const blockedNotice = items.some((item) => !item.isAvailable)
    ? 'Có sản phẩm không còn đặt được. Vui lòng xóa trong giỏ hàng.'
    : items.some(isShortOfStock)
      ? 'Cửa hàng không đủ hàng cho một số sản phẩm. Vui lòng giảm số lượng trong giỏ hàng.'
      : null
  const planHint = paymentMethod !== 'credit' || creditPlan?.termsAccepted ? null
    : creditPlan ? 'Bác đánh dấu đồng ý điều khoản mua chịu để đặt đơn.' : 'Bác chọn cách trả để đặt đơn mua chịu.'
  const canConfirm = !planHint && items.length > 0 && !isLoading && !blockedNotice && hasPermission('MY_ORDERS.CHECKOUT')
    && hasPermission(paymentMethod === 'payos' ? 'MY_PAYMENTS.CREATE' : 'MY_CREDIT.READ')

  const handleAddressChange = <K extends keyof AddressFormValues,>(field: K, value: AddressFormValues[K]) => {
    setAddressErrors(prev => field === 'useAddressBook' ? {} : prev[field] ? { ...prev, [field]: undefined } : prev)
    setAddress((prev) => ({ ...prev, [field]: value }))
  }

  const handleConfirm = async () => {
    if (submitting.current || !canConfirm || items.length === 0) return
    const errors = validateAddressForm(address)
    setAddressErrors(errors)
    if (Object.keys(errors).length > 0) {
      addressFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      const payload: CheckoutRequest = {
        note: address.note.trim() || undefined,
        source: 'FARMER_WEB',
        // Paying into the debt book is a credit order; payOS settles the full amount before the store confirms.
        settlementType: paymentMethod === 'credit' ? 'CREDIT' : 'FULL_PAYMENT',
        // Online orders are always delivered; someone who wants to collect goes to the counter and is served there.
        fulfillmentType: 'DELIVERY',
        creditPlan: paymentMethod === 'credit' ? creditPlan : undefined,
      }

      if (hasPermission('MY_PROFILE.READ') && address.useAddressBook && address.selectedAddressId) {
        payload.addressId = address.selectedAddressId
      } else {
        payload.deliveryAddress = {
          recipientName: address.recipientName,
          recipientPhone: address.phone,
          addressLine: address.addressDetail,
          province: address.province,
          ward: address.ward,
          district: address.district,
        }
      }
      
      const fresh = await refreshCart()
      if (!fresh || !fresh.items.length) throw new Error('Chưa kiểm tra được giỏ hàng. Vui lòng quay lại giỏ và thử lại.')
      if (fresh.items.some(i => !i.isAvailable || isShortOfStock(i))) throw new Error('Giỏ có sản phẩm hết hàng hoặc vượt tồn. Vui lòng quay lại giỏ để điều chỉnh.')
      const order = await ordersApi.createOrder(payload)
      await refreshCart()
      
      if (paymentMethod === 'payos') {
        try {
          await startPayosPayment(order.id)
          return
        } catch (payErr) {
          console.error('PayOS Error:', payErr)
          // The order exists: the success page says payment did not open and links to paying again.
          navigate(`/order-success?orderId=${order.id}&payment=failed`)
          return
        }
      }

      navigate(`/order-success?orderId=${order.id}`)
    } catch (err) {
      const planProblem = err instanceof ApiError ? err.errors?.creditPlan?.[0] : undefined
      if (planProblem) {
        // The store's terms or the season changed since the quote: show the new ones and ask again.
        setQuoteVersion((version) => version + 1)
        setSubmitError(planProblem === 'TERMS_CHANGED'
          ? 'Đại lý vừa đổi điều khoản mua chịu. Bác xem lại lịch trả rồi đồng ý lại.'
          : 'Cách trả bác chọn không còn áp dụng được cho đơn này. Bác chọn lại cách trả.')
      } else if (err instanceof ApiError && /OVERDUE_DEBT/.test(err.detail ?? '')) {
        setQuoteVersion((version) => version + 1)
        setSubmitError('Bác đang có khoản nợ quá hạn lâu. Bác trả xong phần đó rồi mua chịu tiếp, gọi cửa hàng để được xem xét, hoặc chọn thanh toán payOS.')
      } else if (err instanceof ApiError && /credit refused/i.test(err.detail ?? '')) {
        setSubmitError('Bác chưa đủ điều kiện mua chịu (hết hạn mức hoặc chưa có hồ sơ tín dụng). Bác chọn thanh toán payOS nhé.')
      } else if (err instanceof ApiError && /empty/i.test(err.detail ?? '')) {
        setSubmitError('Giỏ hàng đang trống. Bác thêm sản phẩm vào giỏ trước khi thanh toán.')
      } else {
        setSubmitError(describeApiError(err, 'Có lỗi xảy ra khi tạo đơn hàng. Bác thử lại nhé.'))
      }
    } finally {
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  if (!items.length && loadFailed) return <CartReadStatus />

  if (items.length === 0) {
    return (
      <div className="bg-brand-cream text-brand-dark">
        <CheckoutStepper />
        <div className="max-w-3xl mx-auto px-6 py-12 text-center">
          {isLoading ? <p role="status">Đang tải giỏ hàng...</p> : (
            <section className="bg-white border border-brand-dark/10 p-8 space-y-4">
              <h1 className="text-2xl">Giỏ hàng trống</h1>
              <p>Bác vui lòng thêm sản phẩm vào giỏ trước khi thanh toán.</p>
              <Link to="/products" className="inline-flex min-h-11 items-center rounded-full bg-brand-dark px-6 text-white hover:bg-brand-green">
                Chọn sản phẩm
              </Link>
            </section>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-brand-cream text-brand-dark">
      <CheckoutStepper />

      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-5 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          <div className="lg:col-span-7 min-w-0 space-y-4">
            <div ref={addressFormRef}>
              <AddressForm
                values={address}
                onChange={handleAddressChange}
                errors={addressErrors}
              />
            </div>
            <ShippingMethodSelector />
            <PaymentMethodSelector
              paymentMethod={paymentMethod}
              onPaymentMethodChange={(method) => {
                setPaymentMethod(method)
                setSubmitError(null)
              }}
              total={total}
              creditPlan={creditPlan}
              onCreditPlanChange={setCreditPlan}
              quoteVersion={quoteVersion}
            />
          </div>

          <OrderSummarySidebar
            items={items}
            subtotal={subtotal}
            shippingFee={shippingFee}
            total={total}
            onConfirm={handleConfirm}
            isSubmitting={isSubmitting}
            canConfirm={canConfirm}
            hint={planHint}
            error={submitError ?? blockedNotice}
          />
        </div>
      </div>
    </div>
  )
}
