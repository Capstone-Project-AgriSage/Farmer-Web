/**
 * The store's public details, shown on the contact and about pages, the footer, cart, checkout, order pages, AI diagnosis
 * and the home page weather. The system runs one store: change its details here, not in the pages.
 */
export const STORE = {
  name: 'Đại lý Vật tư Nông nghiệp Hai Thắng',
  shortName: 'Đại lý Hai Thắng',
  address: '999 Lê Văn Việt, phường Tăng Nhơn Phú, thành phố Hồ Chí Minh',
  city: 'TP. Hồ Chí Minh',
  phone: '0764 023 678',
  phoneHref: 'tel:0764023678',
  hours: '7:00 – 20:00',
  days: 'tất cả các ngày trong tuần',
  email: 'agrisagee@gmail.com',
  /** About where the store is: the home page weather, and the delivery map before the driver's first position. */
  location: [10.845, 106.795] as [number, number],
}
