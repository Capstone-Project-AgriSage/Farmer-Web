import type { Exchangeable, ReturnSource } from '../../api/exchangesApi'

// The store's return and exchange policy (FLOW_4 §6, 2026-12-03): goods come back within 30 days of receipt and in
// whole selling units (a bag, a bottle). The server enforces it; these helpers make the forms offer only that.

type Item = Exchangeable['items'][number]

export const RETURN_WINDOW_DAYS = 30

/** Whole selling units of [item] that can still be requested back. */
export const maxUnits = (item: Item) =>
  item.conversionToBase > 0 ? Math.floor(item.returnableBaseQuantity / item.conversionToBase) : 0

/** Something is left of [item] but less than one selling unit. */
export const onlyFraction = (item: Item) => item.returnableBaseQuantity > 0 && maxUnits(item) === 0

/**
 * Spreads [units] selling units of [item] over its sources in order (a bag may come from two lots), as the request
 * lines want them; null when they do not fit.
 */
export function allocateUnits(item: Item, units: number): { source: ReturnSource; base: number }[] | null {
  let left = units * item.conversionToBase
  const lines: { source: ReturnSource; base: number }[] = []
  for (const source of item.sources) {
    if (left <= 0) break
    const base = Math.min(left, source.returnableBaseQuantity)
    if (base > 0) { lines.push({ source, base }); left -= base }
  }
  return left === 0 ? lines : null
}

/** "yyyy-MM-dd" → "dd/mm/yyyy". */
export const dayText = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : null)

/** The server's refusals of the policy, in Vietnamese; other errors keep their message. */
export function policyError(e: unknown, fallback: string, verb: 'trả' | 'đổi'): string {
  const text = e instanceof Error ? `${e.message} ${(e as { detail?: string }).detail ?? ''}` : ''
  if (text.includes('return window')) return `Đã quá ${RETURN_WINDOW_DAYS} ngày kể từ ngày nhận hàng nên không còn ${verb} được (chính sách cửa hàng).`
  if (text.includes('whole selling units')) return `Cửa hàng chỉ nhận ${verb} nguyên quy cách bán (nguyên bao, chai…). Vui lòng chọn lại số lượng.`
  return e instanceof Error ? e.message : fallback
}
