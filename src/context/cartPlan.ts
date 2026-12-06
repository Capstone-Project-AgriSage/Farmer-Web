import type { Cart } from '../api/types'

// Adding an advisory plan (several packagings of one product) is all or nothing: the server takes one line per request,
// so when a later line is refused the lines already added are put back to what the cart held before.

export interface CartLineKey {
  storeProductId: string
  productPackagingId: string
}

export type CartUndoStep =
  | { kind: 'remove'; itemId: string }
  | { kind: 'set'; itemId: string; quantity: number }

const keyOf = (line: CartLineKey) => `${line.storeProductId}|${line.productPackagingId}`

/** The requests that bring the `added` lines of `now` back to their quantity in `before` (absent = removed). */
export function undoSteps(before: Cart, now: Cart, added: CartLineKey[]): CartUndoStep[] {
  const steps: CartUndoStep[] = []
  const seen = new Set<string>()
  for (const line of added) {
    const key = keyOf(line)
    if (seen.has(key)) continue
    seen.add(key)
    const item = now.items.find((i) => keyOf(i) === key)
    if (!item) continue
    const previous = before.items.find((i) => keyOf(i) === key)?.quantity ?? 0
    if (previous === 0) steps.push({ kind: 'remove', itemId: item.id })
    else if (item.quantity !== previous) steps.push({ kind: 'set', itemId: item.id, quantity: previous })
  }
  return steps
}
