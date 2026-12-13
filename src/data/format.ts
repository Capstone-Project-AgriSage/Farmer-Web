/** Display only; keep API amounts unchanged for calculations and payments. */
const vnd = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })

export function formatCurrency(amount: number | undefined | null): string {
  const value = amount ?? 0
  return `${vnd.format(Math.abs(value) < 0.5 ? 0 : value)} đ`
}

export const formatVnd = formatCurrency
