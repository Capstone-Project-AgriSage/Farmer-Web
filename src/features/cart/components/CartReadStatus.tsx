import { useCart } from '../../../context/CartContext'

export default function CartReadStatus() {
  const { loadFailed, refreshCart } = useCart()
  return (
    <div className="mx-auto max-w-xl px-5 py-12 text-center text-brand-dark">
      {loadFailed ? (
        <>
          <p role="alert">Chưa tải được giỏ hàng. Bác kiểm tra kết nối rồi thử lại nhé.</p>
          <button type="button" className="focus-ring mt-4 min-h-11 rounded-full bg-brand-dark px-6 text-white"
            onClick={() => void refreshCart()}>Thử lại</button>
        </>
      ) : <p role="status">Đang tải giỏ hàng…</p>}
    </div>
  )
}
