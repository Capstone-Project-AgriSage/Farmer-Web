import { formatVnd } from '../../data/format'
import { formatDate } from './debtLabels'

export interface ScheduleRow {
  number: number
  dueDate: string
  principal: number
  interest: number
  total: number
  /** Shown under the date, for example "Đã trả xong". */
  note?: string
}

/** What is paid and when: one row per payment, the goods and the interest apart. */
export default function PaymentSchedule({ rows, caption }: { rows: ScheduleRow[]; caption: string }) {
  const sum = (key: 'principal' | 'interest' | 'total') => rows.reduce((total, row) => total + row[key], 0)
  const cell = 'py-2.5 pl-2 text-right whitespace-nowrap tabular-nums'
  return (
    <table className="w-full text-[14px] text-text-primary">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-brand-dark/15 text-text-secondary">
          <th scope="col" className="py-2 text-left font-normal">Hạn trả</th>
          <th scope="col" className={`${cell} font-normal hidden sm:table-cell`}>Tiền hàng</th>
          <th scope="col" className={`${cell} font-normal`}>Lãi</th>
          <th scope="col" className={`${cell} font-normal`}>Phải trả</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.number} className="border-b border-brand-dark/10">
            <th scope="row" className="py-2.5 text-left font-normal">
              {rows.length > 1 && <span className="text-text-secondary">Kỳ {row.number}: </span>}
              <span className="whitespace-nowrap">{formatDate(row.dueDate)}</span>
              {row.note && <span className="block text-[13px] text-text-secondary">{row.note}</span>}
            </th>
            <td className={`${cell} hidden sm:table-cell`}>{formatVnd(row.principal)}</td>
            <td className={cell}>{formatVnd(row.interest)}</td>
            <td className={`${cell} font-medium`}>{formatVnd(row.total)}</td>
          </tr>
        ))}
      </tbody>
      {rows.length > 1 && (
        <tfoot>
          <tr>
            <th scope="row" className="py-2.5 text-left font-medium">Cộng</th>
            <td className={`${cell} hidden sm:table-cell`}>{formatVnd(sum('principal'))}</td>
            <td className={cell}>{formatVnd(sum('interest'))}</td>
            <td className={`${cell} font-medium`}>{formatVnd(sum('total'))}</td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}
