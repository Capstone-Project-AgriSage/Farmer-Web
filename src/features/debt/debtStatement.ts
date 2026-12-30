import type { DebtStatementLine } from '../../api/types'
import { METHOD_LABEL } from './debtLabels'

export const MAX_STATEMENT_DAYS = 366

const DAY_MS = 86_400_000
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** Today in Vietnam as yyyy-mm-dd, whatever the time zone of the device. */
export const todayVn = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now)

/** First day of the month `back` months before the month of `iso`. */
export function monthStart(iso: string, back = 0): string {
  const [year, month] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 10)
}

export function statementPeriods(today: string): { label: string; from: string; to: string }[] {
  return [
    { label: 'Tháng này', from: monthStart(today), to: today },
    { label: 'Tháng trước', from: monthStart(today, 1), to: new Date(utc(monthStart(today)) - DAY_MS).toISOString().slice(0, 10) },
    { label: '6 tháng gần đây', from: monthStart(today, 5), to: today },
  ]
}

/** Why a period cannot be asked for, or '' when it can. */
export function periodProblem(from: string, to: string): string {
  if (!from || !to) return 'Bác chọn đủ từ ngày và đến ngày.'
  if (from > to) return 'Từ ngày không được sau đến ngày.'
  if ((utc(to) - utc(from)) / DAY_MS + 1 > MAX_STATEMENT_DAYS) return `Mỗi lần xem được nhiều nhất ${MAX_STATEMENT_DAYS} ngày.`
  return ''
}

export function statementLineText({ kind, reference, detail }: DebtStatementLine): string {
  switch (kind) {
    case 'PURCHASE': return `Mua chịu${reference ? ` đơn ${reference}` : ''}${detail ? `, trả ${detail} kỳ` : ''}`
    case 'MANUAL_DEBT': return `Đại lý ghi nợ ${reference ?? ''}${detail ? `: ${detail}` : ''}`
    case 'INTEREST': return `Lãi trong hạn tháng ${detail}`
    case 'OVERDUE_INTEREST': return `Lãi trả trễ tháng ${detail}`
    case 'PAYMENT': return `Trả nợ, phiếu ${reference}${detail ? ` (${METHOD_LABEL[detail] ?? detail})` : ''}`
    case 'RETURN': return `Trả hàng ${reference ?? ''}${detail ? ` của đơn ${detail}` : ''}`
    default: return `Đại lý giảm nợ ${reference ?? ''}${detail ? `: ${detail}` : ''}`
  }
}
