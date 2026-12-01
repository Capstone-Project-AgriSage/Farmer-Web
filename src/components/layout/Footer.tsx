import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PermissionAction from '../auth/PermissionAction'
import { useMotionPolicy } from '../../motion/useMotionPolicy'
import { STORE } from '../../config/store'

const linkClass =
  'focus-ring-light inline-block py-1 text-[15px] text-white/75 hover:text-white hover:underline underline-offset-4 transition-colors'

/**
 * The brand name across the full width of the footer, sized with container units so it fills the column at every width.
 * full motion: the letters rise one after another the first time the footer scrolls into view (CSS transitions; the footer
 * sits outside the pages' LazyMotion provider). Otherwise it is simply there. Decorative: screen readers skip it.
 */
function Wordmark() {
  const animate = useMotionPolicy() === 'full'
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!animate || !el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [animate])

  const shown = !animate || seen
  return (
    <div ref={ref} aria-hidden="true" className="@container max-w-7xl mx-auto px-6 lg:px-8 overflow-hidden select-none pointer-events-none -mt-6 lg:-mt-12 pb-4 lg:pb-8">
      <p className="whitespace-nowrap text-[26cqw] leading-[1.24] font-light tracking-[-0.05em] text-white">
        {[...'AgriSage'].map((letter, index) => (
          <span
            key={index}
            className="inline-block transition-transform duration-[1100ms] ease-[var(--motion-ease-out)]"
            style={{ transform: shown ? 'translateY(0)' : 'translateY(110%)', transitionDelay: animate ? `${index * 45}ms` : '0ms' }}
          >
            {letter}
          </span>
        ))}
      </p>
    </div>
  )
}

export default function Footer() {
  return (
    <footer className="w-full bg-brand-dark mt-auto text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 lg:px-8 pt-14 lg:pt-16 pb-6 lg:pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
          <div className="md:col-span-5 space-y-4">
            <div>
              <span className="text-xl text-white tracking-tight font-helvetica-neue block">AgriSage</span>
              <span className="text-[13px] uppercase tracking-[0.16em] text-white/65 mt-1 block">
                Nông nghiệp số &amp; chẩn đoán AI
              </span>
            </div>
            <p className="text-[15px] text-white/75 leading-relaxed max-w-md">
              Nền tảng quản trị vật tư nông nghiệp và trợ lý AI nhận diện bệnh hại cây trồng qua ảnh
              chụp. Đồng hành cùng đại lý và nhà nông ĐBSCL.
            </p>
            <div className="space-y-2 text-[15px] text-white/70 pt-1">
              <p>
                <span className="text-white">{STORE.shortName}:</span> {STORE.address}.
              </p>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-[13px] uppercase tracking-[0.16em] text-white/65">Danh mục</h3>
            <ul>
              <li>
                <Link className={linkClass} to="/products">
                  Phân bón NPK &amp; hữu cơ
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/products">
                  Thuốc BVTV trừ bệnh lúa
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/products">
                  Lúa giống xác nhận
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/ai-doctor">
                  Chẩn đoán bệnh lá lúa AI
                </Link>
              </li>
              <PermissionAction codes={['MY_DEBT.READ']} allowGuest><li>
                <Link className={linkClass} to="/debt">
                  Sổ nợ
                </Link>
              </li></PermissionAction>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-[13px] uppercase tracking-[0.16em] text-white/65">Hỗ trợ</h3>
            <ul>
              <li className="py-1 text-[15px] text-white/75">
                Điện thoại cửa hàng:{' '}
                <a className="focus-ring-light text-white hover:underline underline-offset-4" href={STORE.phoneHref}>
                  {STORE.phone}
                </a>{' '}
                ({STORE.hours})
              </li>
              <li className="py-1 text-[15px] text-white/75">
                Email:{' '}
                <a className="focus-ring-light text-white hover:underline underline-offset-4" href={`mailto:${STORE.email}`}>
                  {STORE.email}
                </a>
              </li>
              <li>
                <Link className={linkClass} to="/contact">
                  Liên hệ đại lý
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/knowledge">
                  Kiến thức nông nghiệp
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/about">
                  Giới thiệu AgriSage
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/#tai-ung-dung">
                  Tải ứng dụng
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/chinh-sach">
                  Chính sách &amp; điều khoản
                </Link>
              </li>
            </ul>
            <div className="pt-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 border border-white/20 text-[13px] text-white/75 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-white/80" aria-hidden="true"></span>
                <span>Mở cửa {STORE.hours} mọi ngày</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Wordmark />
      <div className="border-t border-white/10 py-5">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-[13px] text-white/65 gap-2">
          <p>© 2024 AgriSage. Bản quyền kỹ thuật.</p>
          <p>Phát triển vì nền nông nghiệp số Việt Nam</p>
        </div>
      </div>
    </footer>
  )
}
