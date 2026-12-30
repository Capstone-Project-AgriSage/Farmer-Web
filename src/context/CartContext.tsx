import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { cartApi, type AddToCartRequest } from '../api/cartApi'
import { ApiError, describeApiError } from '../api/client'
import type { Cart, CartItem } from '../api/types'
import { refusedLineText, undoSteps, type OrderedLine, type ReorderResult } from './cartPlan'
import { useAuth } from './AuthContext'
import { usePermissions } from './PermissionContext'

interface CartContextValue {
  items: CartItem[]
  itemCount: number
  subtotal: number
  toastMessage: string | null
  loadFailed: boolean
  isLoading: boolean
  /** Resolves to true when the server accepted the line. */
  addToCart: (request: AddToCartRequest, productName: string) => Promise<boolean>
  /** Adds every line or none: a refused line puts the lines already added back. Resolves to true when all were added. */
  addPlanToCart: (lines: AddToCartRequest[], productName: string) => Promise<boolean>
  /** Puts the lines of an old order in the cart. A line the store cannot sell is skipped and named; null when nothing could be tried. */
  reorder: (lines: OrderedLine[]) => Promise<ReorderResult | null>
  updateQuantity: (itemId: string, quantity: number) => Promise<void>
  removeFromCart: (itemId: string) => Promise<void>
  clearCart: () => Promise<void>
  refreshCart: () => Promise<Cart | null>
  showToast: (message: string) => void
}

const CartContext = createContext<CartContextValue | undefined>(undefined)

const TOAST_DURATION_MS = 3200
const EMPTY_CART: Cart = { id: null, items: [], subtotalAmount: 0, priceListId: null }

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const { hasPermission } = usePermissions()
  const canRead = hasPermission('MY_CART.READ')
  const requestVersion = useRef(0)
  const [cart, setCart] = useState<Cart | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  const showToast = (message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToastMessage(message)
    toastTimer.current = setTimeout(() => setToastMessage(null), TOAST_DURATION_MS)
  }

  const refreshCart = useCallback(async (): Promise<Cart | null> => {
    const version = ++requestVersion.current
    const token = localStorage.getItem('agrisage.farmer_token')
    if (!isAuthenticated || !canRead) {
      setCart(EMPTY_CART)
      setIsLoading(false)
      return EMPTY_CART
    }
    setIsLoading(true)
    try {
      const data = await cartApi.getCart()
      if (version === requestVersion.current && token === localStorage.getItem('agrisage.farmer_token')) { setCart(data); return data }
      return null
    } catch {
      // A failed read must not look like a successful empty cart.
      if (version === requestVersion.current && token === localStorage.getItem('agrisage.farmer_token')) setCart(null)
      return null
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }, [isAuthenticated, canRead])

  // The cart lives on the server per farmer: reload it whenever the session changes.
  useEffect(() => {
    refreshCart()
    return () => { requestVersion.current++ }
  }, [refreshCart])

  const cartErrorMessage = (err: unknown, fallback: string) =>
    err instanceof ApiError && err.status === 401
      ? 'Bác vui lòng đăng nhập để mua hàng.'
      : describeApiError(err, fallback)

  const addToCart = async (request: AddToCartRequest, productName: string) => {
    if (!isAuthenticated) {
      showToast('Bác vui lòng đăng nhập để mua hàng.')
      return false
    }
    if (!hasPermission('MY_CART.ADD_ITEM')) {
      showToast('Bác chưa được cấp quyền thêm sản phẩm vào giỏ hàng.')
      return false
    }
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    setIsLoading(true)
    try {
      const data = await cartApi.addItem(request)
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return false
      setCart(data)
      showToast(`Đã thêm "${productName}" vào giỏ hàng`)
      return true
    } catch (err) {
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return false
      showToast(cartErrorMessage(err, 'Không thêm được vào giỏ hàng'))
      if (err instanceof ApiError && err.status === 422) await refreshCart()
      return false
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const addPlanToCart = async (lines: AddToCartRequest[], productName: string) => {
    if (lines.length <= 1) return lines.length === 1 ? addToCart(lines[0], productName) : false
    if (!isAuthenticated) {
      showToast('Bác vui lòng đăng nhập để mua hàng.')
      return false
    }
    if (!hasPermission('MY_CART.ADD_ITEM')) {
      showToast('Bác chưa được cấp quyền thêm sản phẩm vào giỏ hàng.')
      return false
    }
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    const stale = () => version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')
    setIsLoading(true)
    try {
      let before: Cart
      try {
        before = await cartApi.getCart()
      } catch (err) {
        if (!stale()) showToast(cartErrorMessage(err, 'Không thêm được vào giỏ hàng'))
        return false
      }
      let current = before
      const added: AddToCartRequest[] = []
      let refused: unknown = null
      for (const line of lines) {
        try {
          current = await cartApi.addItem(line)
          added.push(line)
        } catch (err) {
          refused = err
          break
        }
      }
      if (refused === null) {
        if (stale()) return false
        setCart(current)
        showToast(`Đã thêm "${productName}" vào giỏ hàng`)
        return true
      }

      let undone = true
      for (const step of undoSteps(before, current, added)) {
        try {
          current = step.kind === 'remove'
            ? await cartApi.removeItem(step.itemId)
            : await cartApi.updateItemQuantity(step.itemId, step.quantity)
        } catch {
          undone = false
          break
        }
      }
      try {
        current = await cartApi.getCart()
      } catch {
        // Keep the last cart a request returned.
      }
      if (stale()) return false
      setCart(current)
      const reason = cartErrorMessage(refused, 'Không thêm được vào giỏ hàng')
      showToast(undone
        ? `Chưa thêm "${productName}" vào giỏ hàng: ${reason}`
        : `Chỉ thêm được một phần "${productName}": ${reason} Bác xem lại giỏ hàng.`)
      return false
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const reorder = async (lines: OrderedLine[]): Promise<ReorderResult | null> => {
    if (!hasPermission('MY_CART.ADD_ITEM')) {
      showToast('Bác chưa được cấp quyền thêm sản phẩm vào giỏ hàng.')
      return null
    }
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    const result: ReorderResult = { added: 0, refused: [], stopped: null }
    let current: Cart | null = null
    setIsLoading(true)
    try {
      for (const line of lines) {
        try {
          current = await cartApi.addItem({ storeProductId: line.storeProductId, productPackagingId: line.productPackagingId, quantity: line.quantity })
          result.added++
        } catch (err) {
          // 422 is about this line only; anything else (network, session, too many requests) stops the rest.
          if (!(err instanceof ApiError) || err.status !== 422) {
            result.stopped = cartErrorMessage(err, 'Không kết nối được máy chủ. Bác thử lại sau.')
            break
          }
          result.refused.push(refusedLineText(line, err))
        }
      }
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return null
      if (current) setCart(current)
      return result
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const updateQuantity = async (itemId: string, quantity: number) => {
    if (!hasPermission('MY_CART.UPDATE')) return
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    setIsLoading(true)
    try {
      const data = await cartApi.updateItemQuantity(itemId, quantity)
      if (version === requestVersion.current && token === localStorage.getItem('agrisage.farmer_token')) setCart(data)
    } catch (err) {
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return
      showToast(cartErrorMessage(err, 'Không cập nhật được số lượng'))
      await refreshCart()
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const removeFromCart = async (itemId: string) => {
    if (!hasPermission('MY_CART.DELETE')) return
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    setIsLoading(true)
    try {
      const data = await cartApi.removeItem(itemId)
      if (version === requestVersion.current && token === localStorage.getItem('agrisage.farmer_token')) setCart(data)
    } catch (err) {
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return
      showToast(cartErrorMessage(err, 'Không xoá được sản phẩm'))
      await refreshCart()
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const clearCart = async () => {
    if (!hasPermission('MY_CART.DELETE')) return
    const token = localStorage.getItem('agrisage.farmer_token')
    const version = ++requestVersion.current
    setIsLoading(true)
    try {
      await cartApi.clearCart()
      if (version === requestVersion.current && token === localStorage.getItem('agrisage.farmer_token')) setCart(EMPTY_CART)
    } catch (err) {
      if (version !== requestVersion.current || token !== localStorage.getItem('agrisage.farmer_token')) return
      showToast(cartErrorMessage(err, 'Không làm trống được giỏ hàng'))
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }

  const items = canRead ? cart?.items || [] : []
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const subtotal = canRead ? cart?.subtotalAmount || 0 : 0

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        toastMessage,
        loadFailed: isAuthenticated && canRead && !isLoading && cart === null,
        isLoading,
        addToCart,
        addPlanToCart,
        reorder,
        updateQuantity,
        removeFromCart,
        clearCart,
        refreshCart,
        showToast
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
