import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Breadcrumb from '../../components/ui/Breadcrumb'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useScrollToHash } from '../../hooks/useScrollToHash'
import { STORE } from '../../config/store'

/**
 * Privacy policy, terms of use and the app's permissions, for the farmer web and the Android app (which links here).
 * Every sentence describes what the system does today (data, providers, rules from FLOW_1..4, AI_DIAGNOSIS, DECISIONS):
 * when a feature or a provider changes, change this page and its date. The Android app's own policy screen is a short
 * version of the same text.
 */
const UPDATED = '03/12/2026'

const contents = [
  { id: 'bao-mat', label: 'Chính sách bảo mật' },
  { id: 'dieu-khoan', label: 'Điều khoản sử dụng' },
  { id: 'quyen-ung-dung', label: 'Quyền ứng dụng xin' },
]

function Part({ id, number, title, children }: { id: string; number: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 pt-12 md:pt-16 border-t border-brand-dark/15 first:border-t-0 first:pt-0">
      <p className="text-[13px] uppercase tracking-[0.16em] text-text-secondary">Phần {number}</p>
      <h2 id={`${id}-title`} className="mt-2 text-3xl md:text-4xl font-light tracking-tight text-text-primary">
        {title}
      </h2>
      <div className="mt-8 space-y-10">{children}</div>
    </section>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-lg md:text-xl font-normal tracking-tight text-text-primary">{title}</h3>
      <div className="mt-3 space-y-3 text-[15px] md:text-base text-text-secondary leading-relaxed">{children}</div>
    </div>
  )
}

function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-disc pl-5 space-y-2 marker:text-brand-dark/40">{children}</ul>
}

const strong = (text: string) => <span className="text-text-primary">{text}</span>

/** Who receives what, besides the store. Cards rather than a table so a phone does not scroll sideways. */
const providers = [
  {
    name: 'Supabase',
    data: 'Cơ sở dữ liệu và kho ảnh của AgriSage: mọi dữ liệu nêu ở trên.',
    why: 'Lưu trữ. Ảnh chẩn đoán nằm trong kho riêng tư, chỉ mở được bằng đường dẫn có chữ ký, có hạn. Ảnh sản phẩm và ảnh bằng chứng giao hàng nằm trong kho công khai: ai có đúng đường dẫn (một chuỗi dài, khó đoán) thì mở được.',
  },
  {
    name: 'Máy chủ chạy AgriSage (dịch vụ đám mây)',
    data: 'Các yêu cầu bạn gửi từ web và ứng dụng.',
    why: 'Xử lý đặt hàng, thanh toán, chẩn đoán, thông báo.',
  },
  {
    name: 'Google (Gemini) hoặc Anthropic (Claude)',
    data: 'Ảnh chẩn đoán, loại cây, danh sách bệnh của loại cây đó và ghi chú bạn viết kèm. Không gửi họ tên, số điện thoại hay địa chỉ.',
    why: 'Nhận diện bệnh từ ảnh. Với thanh long, ảnh do mô hình riêng của nhóm AgriSage phân tích, trên máy chủ của AgriSage.',
  },
  {
    name: 'payOS',
    data: 'Số tiền, mã thanh toán và nội dung chuyển khoản của đơn. Không gửi họ tên hay số điện thoại của bạn.',
    why: 'Tạo trang thanh toán VietQR. Khi bạn trả qua payOS, AgriSage không nhận số tài khoản hay thông tin thẻ của bạn.',
  },
  {
    name: 'Dịch vụ gửi tin nhắn (SMS) và email',
    data: 'Số điện thoại hoặc email, và nội dung tin.',
    why: 'Gửi mã xác minh khi đăng ký, quên mật khẩu; nhắc hạn trả nợ.',
  },
  {
    name: 'OpenStreetMap, Open-Meteo, Google Fonts, Mixkit',
    data: 'Địa chỉ IP của thiết bị, như khi bạn mở bất kỳ trang web nào.',
    why: `Hiển thị bản đồ giao hàng, thời tiết (theo một điểm cố định ở ${STORE.city}, không theo vị trí của bạn), phông chữ và video trang chủ.`,
  },
]

const permissions = [
  {
    name: 'Vị trí (ứng dụng Android)',
    use: 'Chỉ khi bạn bấm "Dùng vị trí hiện tại" lúc nhập địa chỉ giao hàng: toạ độ lúc đó được lưu kèm địa chỉ. Ứng dụng không theo dõi vị trí của bạn và không chạy nền.',
  },
  {
    name: 'Camera và thư viện ảnh',
    use: 'Khi bạn chụp hoặc chọn ảnh để chẩn đoán, ứng dụng mở camera, thư viện ảnh của máy. Chỉ ảnh bạn chọn được gửi đi.',
  },
  {
    name: 'Internet',
    use: 'Để kết nối với máy chủ AgriSage.',
  },
  {
    name: 'Thông báo',
    use: 'Thông báo hiện trong ứng dụng và trên web khi bạn đang mở. Hiện AgriSage không gửi thông báo đẩy ra màn hình khoá.',
  },
  {
    name: 'Web trên điện thoại, máy tính',
    use: 'Trang web không xin quyền vị trí hay camera. Trình duyệt lưu phiên đăng nhập và giỏ hàng ngay trên máy của bạn.',
  },
]

export default function PolicyPage() {
  useDocumentTitle('Chính sách & điều khoản')
  useScrollToHash()

  return (
    <div className="bg-brand-cream text-brand-dark">
      <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Chính sách & điều khoản' }]} />

      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-14 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-24 space-y-6">
            <div>
              <h1 className="text-[length:var(--type-display)] leading-[var(--type-display-lh)] font-light tracking-tight text-text-primary">
                Chính sách &amp; điều khoản
              </h1>
              <p className="mt-4 text-[15px] text-text-secondary leading-relaxed">
                Áp dụng cho trang web và ứng dụng AgriSage dành cho nông dân. Cập nhật ngày {UPDATED}.
              </p>
            </div>
            <nav aria-label="Mục lục" className="border-t border-brand-dark/15 pt-4">
              <ol className="space-y-1">
                {contents.map((item, index) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="focus-ring inline-flex gap-3 py-1.5 text-[15px] text-text-primary hover:underline underline-offset-4">
                      <span className="text-text-muted tabular-nums">{index + 1}.</span>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </div>
        </aside>

        <article className="lg:col-span-8 space-y-12 md:space-y-16">
          <div className="p-6 md:p-8 bg-white border border-brand-dark/15 rounded-[var(--radius-surface)]">
            <h2 className="text-[13px] uppercase tracking-[0.16em] text-text-secondary">Tóm tắt</h2>
            <ul className="mt-4 space-y-3 text-[15px] md:text-base text-text-primary leading-relaxed list-disc pl-5 marker:text-brand-dark/40">
              <li>Bạn chỉ cung cấp những gì cần cho mua bán, giao hàng, sổ nợ và chẩn đoán cây trồng.</li>
              <li>Ảnh cây trồng được gửi cho dịch vụ AI để phân tích. AgriSage không bán dữ liệu của bạn và không dùng nó để quảng cáo.</li>
              <li>Kết quả AI chỉ để tham khảo. Luôn đọc nhãn thuốc và hỏi kỹ sư hoặc cửa hàng khi chưa chắc.</li>
            </ul>
          </div>

          <Part id="bao-mat" number="1" title="Chính sách bảo mật">
            <Block title="Ai quản lý dữ liệu của bạn">
              <p>
                AgriSage là phần mềm mà cửa hàng vật tư nông nghiệp (gọi là {strong('Đại lý')}) dùng để bán hàng, giao hàng, ghi sổ nợ
                và tư vấn cho bạn. Đại lý quản lý tài khoản và giao dịch của bạn. Mọi câu hỏi về dữ liệu, bạn gửi qua trang{' '}
                <Link to="/contact" className="focus-ring text-text-primary underline underline-offset-4 hover:no-underline">
                  Liên hệ
                </Link>
                .
              </p>
            </Block>

            <Block title="Dữ liệu chúng tôi thu thập">
              <Bullets>
                <li>
                  {strong('Tài khoản:')} họ tên, số điện thoại, email (nếu có) và mật khẩu. Mật khẩu chỉ được lưu dưới dạng băm, không ai
                  đọc được mật khẩu gốc, kể cả Đại lý.
                </li>
                <li>
                  {strong('Địa chỉ giao hàng:')} địa chỉ bạn nhập. Trên ứng dụng Android, nếu bạn bấm "Dùng vị trí hiện tại", toạ độ lúc đó
                  được lưu kèm địa chỉ.
                </li>
                <li>{strong('Mua bán:')} giỏ hàng, đơn hàng, thanh toán, hoá đơn, đổi trả, hạn mức mua chịu và sổ nợ.</li>
                <li>
                  {strong('Tài khoản nhận tiền hoàn:')} tên ngân hàng, số tài khoản và chủ tài khoản, chỉ khi bạn tự nhập để nhận tiền
                  hoàn của một lần đổi hàng bằng chuyển khoản. Chỉ bạn và Đại lý xem được; thông báo và danh sách không hiện số này.
                </li>
                <li>
                  {strong('Giao hàng:')} người nhận, các lần giao và ảnh bằng chứng do tài xế chụp khi giao. Trong lúc đơn của bạn đang được
                  giao, bạn xem được vị trí của tài xế; AgriSage không theo dõi vị trí của bạn.
                </li>
                <li>{strong('Chẩn đoán cây trồng:')} ảnh bạn gửi, loại cây, ghi chú (nếu có) và kết quả.</li>
                <li>{strong('Liên hệ và thông báo:')} yêu cầu bạn gửi cho Đại lý, báo sai sót công nợ, thông báo trong ứng dụng.</li>
                <li>{strong('Kỹ thuật:')} phiên đăng nhập và nhật ký hệ thống dùng để sửa lỗi, chống gian lận.</li>
              </Bullets>
            </Block>

            <Block title="Dữ liệu được dùng để làm gì">
              <Bullets>
                <li>Tạo và bảo vệ tài khoản; gửi mã xác minh qua SMS khi đăng ký hoặc quên mật khẩu.</li>
                <li>Xử lý đơn hàng, thanh toán, giao hàng, hoá đơn và đổi trả.</li>
                <li>Quản lý mua chịu và sổ nợ; nhắc hạn trả nợ qua SMS và thông báo.</li>
                <li>Chẩn đoán bệnh từ ảnh và gợi ý sản phẩm từ danh sách Đại lý đã duyệt.</li>
              </Bullets>
              <p>
                Hiện AgriSage không dùng ảnh của bạn để huấn luyện mô hình AI. Nếu điều này thay đổi, trang này sẽ được cập nhật và bạn
                được báo trước.
              </p>
            </Block>

            <Block title="Dữ liệu được gửi cho ai">
              <p>Ngoài Đại lý, dữ liệu chỉ đi tới những dịch vụ cần để AgriSage hoạt động:</p>
              <ul className="space-y-3">
                {providers.map((provider) => (
                  <li key={provider.name} className="p-4 md:p-5 bg-white border border-brand-dark/10 rounded-[var(--radius-surface)]">
                    <p className="text-text-primary">{provider.name}</p>
                    <p className="mt-1 text-[15px]">{provider.data}</p>
                    <p className="mt-1 text-[15px] text-text-muted">{provider.why}</p>
                  </li>
                ))}
              </ul>
              <p>
                Các dịch vụ trên đặt máy chủ ở nước ngoài, trong khu vực châu Á – Thái Bình Dương; Google và Anthropic xử lý ảnh theo điều
                khoản dịch vụ của họ. AgriSage không bán, không cho thuê dữ liệu của bạn.
              </p>
            </Block>

            <Block title="Ai xem được dữ liệu của bạn">
              <Bullets>
                <li>{strong('Bạn:')} hồ sơ, đơn hàng, sổ nợ và các lần chẩn đoán của chính mình.</li>
                <li>
                  {strong('Nhân viên Đại lý')} (theo quyền được giao): thông tin cần cho bán hàng, giao hàng, công nợ và các lần chẩn đoán
                  để tư vấn cho bạn.
                </li>
                <li>{strong('Tài xế:')} tên, số điện thoại, địa chỉ người nhận và hàng của những chuyến được giao cho họ.</li>
              </Bullets>
            </Block>

            <Block title="Lưu trữ bao lâu">
              <p>
                Dữ liệu được giữ trong thời gian bạn còn dùng tài khoản. Đơn hàng, thanh toán, hoá đơn và sổ nợ là sổ sách của Đại lý nên
                vẫn được giữ khi tài khoản ngừng dùng; hệ thống đánh dấu ngừng dùng thay vì xoá hẳn, để mọi khoản tiền luôn đối chiếu
                được.
              </p>
            </Block>

            <Block title="Quyền của bạn">
              <Bullets>
                <li>Xem, sửa hồ sơ và địa chỉ, đổi mật khẩu trong mục Tài khoản.</li>
                <li>Hỏi Đại lý đang lưu dữ liệu nào về bạn, yêu cầu sửa, ngừng xử lý hoặc khoá tài khoản: gửi qua trang Liên hệ.</li>
                <li>Rút lại đồng ý bất cứ lúc nào; khi đó một số chức năng như mua chịu, giao hàng sẽ không dùng được.</li>
              </Bullets>
            </Block>

            <Block title="Bảo vệ dữ liệu">
              <Bullets>
                <li>Kết nối được mã hoá (HTTPS); mỗi nhân viên chỉ thấy phần việc được phân quyền; mọi thay đổi công nợ đều được ghi lại.</li>
                <li>Phiên đăng nhập tự hết hạn; bạn có thể đăng xuất bất cứ lúc nào.</li>
                <li>
                  Không đưa mật khẩu hay mã xác minh SMS cho bất kỳ ai, kể cả người tự nhận là nhân viên AgriSage hay Đại lý.
                </li>
              </Bullets>
            </Block>
          </Part>

          <Part id="dieu-khoan" number="2" title="Điều khoản sử dụng">
            <Block title="Tài khoản">
              <Bullets>
                <li>Mỗi số điện thoại dùng cho một tài khoản. Bạn cung cấp thông tin đúng và tự giữ mật khẩu.</li>
                <li>Đại lý có thể tạm khoá quyền mua chịu của bạn, luôn kèm lý do; hệ thống không tự khoá.</li>
                <li>Tài khoản dùng trái điều khoản này có thể bị Đại lý ngừng.</li>
              </Bullets>
            </Block>

            <Block title="Giá và đơn hàng">
              <Bullets>
                <li>Giá do Đại lý niêm yết. Khi đặt hàng, máy chủ tính lại giá và tổng tiền; số tiền trên đơn đã xác nhận là số tiền cuối cùng.</li>
                <li>Đơn được Đại lý xác nhận thì hàng mới được giữ. Đơn thanh toán ngay phải trả đủ trước khi xác nhận.</li>
                <li>Đơn trả ngay có thể giao làm nhiều chuyến; đơn mua chịu chỉ giao một lần, phần bạn không nhận sẽ hủy. Đại lý chỉ giao hàng còn hạn sử dụng.</li>
              </Bullets>
            </Block>

            <Block title="Thanh toán và hoàn tiền">
              <Bullets>
                <li>Thanh toán qua payOS (VietQR) hoặc tiền mặt tại cửa hàng.</li>
                <li>Hệ thống không tự hoàn tiền qua payOS: khi cần hoàn, Đại lý trả trực tiếp cho bạn và ghi lại trên hệ thống.</li>
              </Bullets>
            </Block>

            <Block title="Mua chịu và sổ nợ">
              <Bullets>
                <li>Chỉ nông dân có tài khoản và được Đại lý cấp hạn mức mới mua chịu được; khách mua lẻ không mua chịu.</li>
                <li>Khoản nợ chỉ phát sinh cho phần hàng đã giao thành công mà chưa trả. Mỗi lần nợ tăng, giảm đều được ghi vào sổ nợ.</li>
                <li>Khi đặt đơn mua chịu, bạn chọn trả cuối tháng, trả góp hằng tháng hoặc trả cuối vụ, xem lịch trả rồi mới đồng ý. Bạn được nhắc qua SMS và thông báo trước và sau hạn.</li>
                <li>Trả cuối tháng đúng hạn thì không lãi. Với trả góp và trả cuối vụ, số tháng miễn lãi tùy hạng tín dụng và có thể bằng 0. Bạn xem lịch trả và tiền lãi từng kỳ trước khi đồng ý.</li>
                <li>Trả trễ thì lãi trả trễ tính theo số ngày trên gốc quá hạn. Khoản trễ quá số ngày cửa hàng quy định có thể khiến bạn tạm thời không được mua chịu. Bạn có thể liên hệ cửa hàng để xét ngoại lệ cho từng đơn. Không có phí hay tiền phạt nào khác.</li>
                <li>Thấy khoản nợ chưa đúng, bạn báo sai sót ngay trong mục Sổ nợ để Đại lý kiểm tra.</li>
              </Bullets>
            </Block>

            <Block title="Đổi trả">
              <Bullets>
                <li>
                  Đổi hoặc trả hàng trong 7 ngày kể từ ngày nhận hàng (tính đến hết ngày thứ 7) và chỉ nhận nguyên quy cách bán
                  (nguyên bao, chai…), không nhận phần lẻ. Số lượng trả không vượt quá số đã nhận.
                </li>
                <li>Tiền hàng trả lại được trừ trước vào khoản nợ chưa trả của chính đơn đó; phần còn lại được hoàn cho bạn.</li>
                <li>
                  Đổi tại nhà: nhân viên đến lấy hàng cần đổi, Đại lý kiểm tra rồi giao hàng mới tới bạn. Hàng mới đắt hơn thì bạn trả
                  phần chênh lệch qua payOS; rẻ hơn thì Đại lý hoàn bằng tiền mặt (nhân viên giao hàng mang đến, bạn ký nhận) hoặc
                  chuyển khoản vào tài khoản bạn nhập.
                </li>
              </Bullets>
            </Block>

            <Block title="Chẩn đoán bằng AI">
              <Bullets>
                <li>Kết quả chỉ để tham khảo, không thay thế kỹ sư nông nghiệp. AI cho biết nó chắc chắn hay chưa chắc chắn.</li>
                <li>
                  Sản phẩm gợi ý chỉ lấy từ danh sách Đại lý đã duyệt, có nguồn đăng ký rõ ràng, và chỉ khi AI chắc chắn. Khi AI chưa chắc
                  chắn, AgriSage không gợi ý thuốc hoá học.
                </li>
                <li>Luôn đọc nhãn, dùng đúng liều, đúng thời gian cách ly và mang đồ bảo hộ khi phun thuốc.</li>
              </Bullets>
            </Block>

            <Block title="Không được làm">
              <Bullets>
                <li>Dùng tài khoản của người khác hoặc cho người khác dùng tài khoản của mình.</li>
                <li>Gửi ảnh, nội dung không liên quan, xúc phạm, hoặc tìm cách phá hoại, dò quét hệ thống.</li>
              </Bullets>
            </Block>

            <Block title="Thay đổi">
              <p>
                AgriSage có thể tạm ngừng để bảo trì. Khi chính sách và điều khoản thay đổi, ngày cập nhật ở đầu trang đổi theo; thay đổi
                quan trọng được báo trong ứng dụng.
              </p>
            </Block>
          </Part>

          <Part id="quyen-ung-dung" number="3" title="Quyền ứng dụng xin">
            <ul className="space-y-3">
              {permissions.map((permission) => (
                <li key={permission.name} className="p-4 md:p-5 bg-white border border-brand-dark/10 rounded-[var(--radius-surface)]">
                  <p className="text-text-primary">{permission.name}</p>
                  <p className="mt-1 text-[15px] text-text-secondary leading-relaxed">{permission.use}</p>
                </li>
              ))}
            </ul>
            <p className="text-[15px] md:text-base text-text-secondary leading-relaxed">
              Ứng dụng Android được tải từ{' '}
              <Link to="/#tai-ung-dung" className="focus-ring text-text-primary underline underline-offset-4 hover:no-underline">
                trang chủ AgriSage
              </Link>
              . Chỉ cài tệp tải từ đó; tệp từ nơi khác có thể đã bị sửa.
            </p>
          </Part>
        </article>
      </div>
    </div>
  )
}
