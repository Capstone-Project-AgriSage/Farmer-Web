import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatVnd } from '../../data/format'
import { debtApi } from '../../api/debtApi'
import { describeApiError } from '../../api/client'
import type { DebtStatement } from '../../api/types'
import Modal from '../../components/ui/Modal'
import { formatDateTime } from '../order/orderLabels'
import { formatDate } from './debtLabels'
import { periodProblem, statementLineText, statementPeriods, todayVn } from './debtStatement'
import './debtStatement.css'

const increases = (s: DebtStatement) => s.totals.purchases + s.totals.interest + s.totals.overdueInterest
const decreases = (s: DebtStatement) => s.totals.payments + s.totals.returns + s.totals.reductions

/** What the farmer owes, how it changed over a period, and a paper copy to sign with the store. Read only. */
export default function DebtStatementModal({ onClose }: { onClose: () => void }) {
  const today = todayVn()
  const periods = statementPeriods(today)
  const [from, setFrom] = useState(periods[0].from)
  const [to, setTo] = useState(periods[0].to)
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState<DebtStatement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const problem = periodProblem(from, to)

  useEffect(() => {
    setData(null)
    setError(null)
    if (problem) return
    const controller = new AbortController()
    debtApi
      .getStatement(from, to, controller.signal)
      .then((result) => !controller.signal.aborted && setData(result))
      .catch((err) => !controller.signal.aborted && setError(describeApiError(err, 'Không tải được bảng đối chiếu công nợ.')))
    return () => controller.abort()
  }, [from, to, problem, retry])

  const field = 'focus-ring mt-1 block w-full min-h-[44px] rounded-[var(--radius-input)] border border-brand-dark/25 bg-white px-3 text-base text-text-primary'

  return (
    <>
      <Modal
        title="Đối chiếu công nợ"
        icon="account_balance_wallet"
        onClose={onClose}
        footer={
          <>
            <button type="button" onClick={onClose} className="focus-ring min-h-[44px] px-6 rounded-full border border-brand-dark/30 text-[15px] text-text-primary hover:bg-brand-light transition-colors">
              Đóng
            </button>
            <button type="button" disabled={!data} onClick={() => window.print()} className="focus-ring min-h-[44px] px-6 rounded-full bg-brand-dark hover:opacity-90 disabled:opacity-60 text-white text-[15px] transition-opacity">
              In bảng đối chiếu
            </button>
          </>
        }
      >
        <div className="space-y-5 text-[15px]">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn khoảng thời gian">
            {periods.map((p) => {
              const active = from === p.from && to === p.to
              return (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFrom(p.from)
                    setTo(p.to)
                  }}
                  className={`focus-ring min-h-[44px] px-4 rounded-full text-[15px] transition-colors ${active ? 'bg-brand-dark text-white' : 'border border-brand-dark/25 text-text-primary hover:border-brand-dark/60'}`}
                >
                  {p.label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex-1 min-w-[150px] text-text-secondary">
              Từ ngày
              <input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className={field} />
            </label>
            <label className="flex-1 min-w-[150px] text-text-secondary">
              Đến ngày
              <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={field} />
            </label>
          </div>

          {problem && <p role="alert" className="text-status-error">{problem}</p>}
          {error && (
            <div role="alert" className="p-4 border border-status-error/40 bg-status-error-surface rounded-[var(--radius-surface)] flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <button type="button" onClick={() => setRetry((n) => n + 1)} className="focus-ring min-h-[44px] px-5 rounded-full border border-brand-dark/30 bg-white">
                Tải lại
              </button>
            </div>
          )}
          {!problem && !error && !data && <div className="h-56 bg-brand-dark/10 rounded-[var(--radius-surface)] animate-pulse" aria-busy="true" aria-label="Đang tải bảng đối chiếu" />}
          {data && <StatementSummary data={data} />}
        </div>
      </Modal>
      {data && createPortal(<StatementPaper data={data} />, document.body)}
    </>
  )
}

function StatementSummary({ data }: { data: DebtStatement }) {
  const row = 'flex items-baseline justify-between gap-4 py-2'
  return (
    <>
      <dl className="px-4 py-2 border border-brand-dark/15 rounded-[var(--radius-surface)] divide-y divide-brand-dark/10" aria-label="Tóm tắt công nợ">
        <div className={row}><dt className="text-text-secondary">Nợ đầu kỳ ({formatDate(data.fromDate)})</dt><dd className="whitespace-nowrap">{formatVnd(data.opening.total)}</dd></div>
        <div className={row}><dt className="text-text-secondary">Tăng trong kỳ</dt><dd className="whitespace-nowrap">{formatVnd(increases(data))}</dd></div>
        <div className={row}><dt className="text-text-secondary">Giảm trong kỳ</dt><dd className="whitespace-nowrap text-primary-dark">{formatVnd(decreases(data))}</dd></div>
        <div className={row}><dt className="font-medium">Nợ cuối kỳ ({formatDate(data.toDate)})</dt><dd className="whitespace-nowrap text-xl font-medium">{formatVnd(data.closing.total)}</dd></div>
      </dl>
      <p className="text-text-secondary leading-relaxed">
        Nợ cuối kỳ gồm tiền gốc {formatVnd(data.closing.principal)}, lãi trong hạn {formatVnd(data.closing.interest)}, lãi trả trễ {formatVnd(data.closing.overdueInterest)}.
        {data.overdueAmount > 0 && <> Trong đó <strong className="font-medium text-status-warning">{formatVnd(data.overdueAmount)}</strong> đã qua hạn.</>}
      </p>

      <section aria-label="Phát sinh trong kỳ">
        <h3 className="font-medium text-text-primary">Phát sinh trong kỳ</h3>
        {data.lines.length === 0 ? (
          <p className="mt-2 text-text-secondary">Không có phát sinh trong khoảng thời gian này.</p>
        ) : (
          <ul className="mt-1 divide-y divide-brand-dark/10">
            {data.lines.map((line, index) => (
              <li key={index} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-text-primary [overflow-wrap:anywhere]">{statementLineText(line)}</p>
                  <p className="mt-0.5 text-text-secondary">{formatDate(line.date)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`font-medium ${line.decrease > 0 ? 'text-primary-dark' : 'text-text-primary'}`}>{line.decrease > 0 ? `- ${formatVnd(line.decrease)}` : `+ ${formatVnd(line.increase)}`}</p>
                  <p className="mt-0.5 text-text-secondary">Còn nợ {formatVnd(line.balance)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="p-4 bg-brand-light/40 rounded-[var(--radius-surface)] text-text-primary leading-relaxed">
        Thấy số nào chưa đúng, bác bấm “Khiếu nại” ở khoản nợ đó trong Sổ nợ, hoặc gọi {data.store.name}{data.store.phoneNumber ? ` (${data.store.phoneNumber})` : ''}.
      </p>
    </>
  )
}

function StatementPaper({ data }: { data: DebtStatement }) {
  return (
    <article className="debt-statement-print">
      <p><strong>{data.store.name}</strong></p>
      <p>{[data.store.address, data.store.phoneNumber && `ĐT ${data.store.phoneNumber}`].filter(Boolean).join(' · ')}</p>
      <h1 style={{ margin: '12px 0 0', fontSize: 18, fontWeight: 700, textAlign: 'center' }}>BẢNG ĐỐI CHIẾU CÔNG NỢ</h1>
      <p style={{ marginBottom: 12, textAlign: 'center' }}>Từ ngày {formatDate(data.fromDate)} đến ngày {formatDate(data.toDate)}</p>
      <p>Khách hàng: <strong>{data.customer.name}</strong>{data.customer.phoneNumber && ` · ĐT ${data.customer.phoneNumber}`}</p>
      {data.customer.address && <p>Địa chỉ: {data.customer.address}</p>}
      <table>
        <thead><tr><th>Ngày</th><th>Nội dung</th><th className="money">Tăng nợ</th><th className="money">Giảm nợ</th><th className="money">Còn nợ</th></tr></thead>
        <tbody>
          <tr><td>{formatDate(data.fromDate)}</td><td colSpan={3}><strong>Nợ đầu kỳ</strong></td><td className="money">{formatVnd(data.opening.total)}</td></tr>
          {data.lines.map((line, index) => (
            <tr key={index}>
              <td>{formatDate(line.date)}</td><td>{statementLineText(line)}</td>
              <td className="money">{line.increase > 0 && formatVnd(line.increase)}</td>
              <td className="money">{line.decrease > 0 && formatVnd(line.decrease)}</td>
              <td className="money">{formatVnd(line.balance)}</td>
            </tr>
          ))}
          <tr><td>{formatDate(data.toDate)}</td><td><strong>Nợ cuối kỳ</strong></td><td className="money">{formatVnd(increases(data))}</td><td className="money">{formatVnd(decreases(data))}</td><td className="money"><strong>{formatVnd(data.closing.total)}</strong></td></tr>
        </tbody>
      </table>
      <p>Nợ cuối kỳ gồm: tiền gốc {formatVnd(data.closing.principal)}, lãi trong hạn {formatVnd(data.closing.interest)}, lãi trả trễ {formatVnd(data.closing.overdueInterest)}.{data.overdueAmount > 0 && ` Trong đó đã quá hạn ${formatVnd(data.overdueAmount)}.`}</p>
      {data.openEntries.length > 0 && (
        <table>
          <thead><tr><th>Khoản còn nợ</th><th>Hạn trả</th><th className="money">Tiền gốc</th><th className="money">Tiền lãi</th><th className="money">Còn nợ</th></tr></thead>
          <tbody>
            {data.openEntries.map((e) => (
              <tr key={e.debtEntryId}>
                <td>{e.entryNumber}{e.orderNumber && ` (đơn ${e.orderNumber})`}</td>
                <td>{formatDate(e.dueDate)}{e.overdueDays > 0 && `, trễ ${e.overdueDays} ngày`}</td>
                <td className="money">{formatVnd(e.principal)}</td><td className="money">{formatVnd(e.interest + e.overdueInterest)}</td><td className="money">{formatVnd(e.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>Hai bên đã đối chiếu và xác nhận số nợ đến hết ngày {formatDate(data.toDate)} là <strong>{formatVnd(data.closing.total)}</strong>.</p>
      <div className="signatures"><p>Khách hàng<br />(Ký, ghi rõ họ tên)</p><p>Đại diện cửa hàng<br />(Ký, ghi rõ họ tên)</p></div>
      <p>Lập lúc {formatDateTime(data.generatedAt)}</p>
    </article>
  )
}
