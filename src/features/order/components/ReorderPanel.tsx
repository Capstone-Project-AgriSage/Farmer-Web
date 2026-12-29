import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { OrderItemResponse } from '../../../api/types'
import { useCart } from '../../../context/CartContext'
import type { ReorderResult } from '../../../context/cartPlan'

/** "Mua lại": the lines of a finished order go back to the cart at today's prices; what the store no longer has is named. */
export default function ReorderPanel({ items }: { items: OrderItemResponse[] }) {
  const { reorder, showToast } = useCart()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  // State only changes on the next render; a double click would add every line twice.
  const running = useRef(false)
  const [result, setResult] = useState<ReorderResult | null>(null)

  const buyAgain = async () => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setResult(null)
    try {
      const done = await reorder(items)
      if (!done) return
      if (done.refused.length === 0 && !done.stopped) {
        showToast(`Đã thêm ${done.added} sản phẩm vào giỏ hàng theo giá hiện tại`)
        navigate('/cart')
      } else {
        setResult(done)
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <div className="mt-6">
      {/* After a partial result the same button would add the accepted lines a second time. */}
      {!result?.added && (
        <button
          type="button"
          onClick={buyAgain}
          disabled={busy}
          className="focus-ring inline-flex items-center gap-2 min-h-[44px] px-6 rounded-full bg-brand-dark text-white hover:bg-brand-green text-[15px] transition-colors disabled:opacity-60"
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">shopping_cart</span>
          {busy ? 'Đang thêm vào giỏ…' : 'Mua lại'}
        </button>
      )}
      {result && (
        <div role="alert" className="mt-4 p-4 border-l-4 border-status-warning bg-status-warning-surface text-[15px] text-text-primary space-y-2">
          <p className="font-medium">
            {result.added > 0 ? `Đã thêm ${result.added} trên ${items.length} sản phẩm vào giỏ hàng.` : 'Chưa thêm được sản phẩm nào vào giỏ hàng.'}
          </p>
          {result.refused.length > 0 && (
            <ul className="list-disc pl-5 space-y-1">
              {result.refused.map((text) => <li key={text}>{text}</li>)}
            </ul>
          )}
          {result.stopped && <p>{result.stopped}</p>}
          {result.added > 0 && <Link to="/cart" className="focus-ring inline-block font-medium underline">Xem giỏ hàng</Link>}
        </div>
      )}
    </div>
  )
}
