import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Download, Share, Smartphone, SquarePlus } from 'lucide-react'
import Reveal from '../../../components/ui/Reveal'
import SectionHeader from '../../../components/ui/SectionHeader'
import { androidApk } from '../appDownload'

type Platform = 'android' | 'ios' | null

/** The visitor's phone, to mark the card that is for them. An iPad that reports itself as a Mac still has touch points. */
function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  return null
}

function Card({ title, subtitle, mine, testId, children }: { title: string; subtitle: string; mine: boolean; testId: string; children: ReactNode }) {
  return (
    <div
      data-testid={testId}
      className={`h-full flex flex-col gap-6 p-6 md:p-8 bg-white border rounded-[var(--radius-surface)] ${mine ? 'border-brand-dark/50' : 'border-brand-dark/15'}`}
    >
      <div className="flex flex-col items-start gap-3">
        {/* Its own line, above the title: beside it, it squeezes the subtitle on a phone. */}
        {mine && <span className="text-[12px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full bg-brand-dark text-white">Máy của bạn</span>}
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 shrink-0 rounded-full bg-brand-cream border border-brand-dark/10 flex items-center justify-center">
            <Smartphone className="w-5 h-5 text-text-primary" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-xl md:text-2xl font-normal tracking-tight text-text-primary">{title}</h3>
            <p className="text-sm text-text-secondary">{subtitle}</p>
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="space-y-3 text-[15px] text-text-secondary leading-relaxed list-decimal pl-5 marker:text-text-primary">{children}</ol>
}

// Full width on a phone, so the label stays on one line; its own width from sm up.
const primaryButton =
  'focus-ring w-full sm:w-auto sm:self-start inline-flex items-center justify-center gap-2 min-h-[52px] px-5 sm:px-7 rounded-full bg-brand-dark text-white hover:bg-brand-green text-base transition-colors'

/**
 * Home page: get AgriSage on a phone. Android downloads the APK (its address comes from the deployment, appDownload.ts);
 * iPhone has no app yet, so it uses the web from Safari and puts an AgriSage icon on its home screen.
 */
export default function AppDownloadSection() {
  const platform = detectPlatform()
  const meta = [androidApk.version && `Phiên bản ${androidApk.version}`, androidApk.size, 'tệp .apk'].filter(Boolean).join(' · ')

  return (
    <section id="tai-ung-dung" aria-label="Tải ứng dụng AgriSage" className="w-full scroll-mt-20 py-20 md:py-28 bg-white/60 border-y border-brand-dark/10">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <SectionHeader
          eyebrow="Ứng dụng"
          title="AgriSage trên điện thoại"
          description="Đặt hàng, xem sổ nợ và chụp ảnh cây trồng để chẩn đoán ngay tại ruộng."
        />

        <div className="mt-10 md:mt-14 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Reveal className={platform === 'ios' ? 'lg:order-2' : ''}>
            <Card title="Android" subtitle="Ứng dụng AgriSage cho nông dân" mine={platform === 'android'} testId="app-android">
              <div className="flex flex-col gap-2">
                {androidApk.url ? (
                  <a href={androidApk.url} download className={primaryButton} data-testid="apk-download">
                    <Download className="w-5 h-5" aria-hidden="true" />
                    Tải ứng dụng cho Android
                  </a>
                ) : (
                  <span
                    role="link"
                    aria-disabled="true"
                    className="w-full sm:w-auto sm:self-start inline-flex items-center justify-center gap-2 min-h-[52px] px-5 sm:px-7 rounded-full bg-brand-dark/10 text-text-secondary text-base cursor-not-allowed"
                    data-testid="apk-coming-soon"
                  >
                    <Download className="w-5 h-5" aria-hidden="true" />
                    Bản Android sắp có
                  </span>
                )}
                {androidApk.url && <p className="text-sm text-text-muted">{meta}</p>}
              </div>
              <Steps>
                <li>Bấm tải, rồi mở tệp vừa tải trong mục Tải xuống của máy.</li>
                <li>
                  Nếu máy hỏi, cho phép trình duyệt <span className="text-text-primary">cài ứng dụng không rõ nguồn gốc</span>. Chỉ cài
                  tệp tải từ trang AgriSage này.
                </li>
                <li>Mở AgriSage và đăng nhập bằng số điện thoại đã đăng ký.</li>
              </Steps>
            </Card>
          </Reveal>

          <Reveal delay={0.1} className={platform === 'ios' ? 'lg:order-1' : ''}>
            <Card title="iPhone" subtitle="Dùng ngay trên trình duyệt Safari" mine={platform === 'ios'} testId="app-iphone">
              <Steps>
                <li>Mở trang AgriSage bằng Safari.</li>
                <li>
                  Bấm nút Chia sẻ{' '}
                  <Share className="inline w-4 h-4 -mt-1 text-text-primary" aria-label="(biểu tượng chia sẻ)" /> ở thanh dưới màn hình.
                </li>
                <li>
                  Chọn <span className="text-text-primary">Thêm vào MH chính</span>{' '}
                  <SquarePlus className="inline w-4 h-4 -mt-1 text-text-primary" aria-hidden="true" />. Biểu tượng AgriSage nằm trên màn
                  hình chính, bấm vào là mở AgriSage.
                </li>
              </Steps>
              <p className="mt-auto text-sm text-text-muted">Ứng dụng riêng cho iPhone đang được phát triển.</p>
            </Card>
          </Reveal>
        </div>

        <p className="mt-8 text-sm text-text-secondary">
          Khi cài và dùng AgriSage, bạn đồng ý với{' '}
          <Link to="/chinh-sach" className="focus-ring text-text-primary underline underline-offset-4 hover:no-underline">
            Chính sách &amp; điều khoản
          </Link>
          .
        </p>
      </div>
    </section>
  )
}
