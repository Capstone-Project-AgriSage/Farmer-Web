import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
// Vite colours its output when attached to a terminal; strip it before looking for the 'Local:' line.
const ANSI_COLOR = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g')

// Home page "Tải ứng dụng" (Android APK, iPhone through Safari) and the policy page /chinh-sach (privacy, terms, app
// permissions), with the links that lead there. Every /api request and every outside host is faked: no backend, no data.
//
//   node scripts/test-app-download-policy.mjs   (starts two Vite servers: with an APK address and without one)
//   APP_PLAYWRIGHT_MODULE=<path to playwright-core/index.mjs>  APP_BROWSER_CHANNEL=msedge  (optional)
//   APP_TEST_PORTS=5196,5197  (optional)
const { chromium } = await import(process.env.APP_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.APP_PLAYWRIGHT_MODULE).href : 'playwright')
const [portWith, portWithout] = (process.env.APP_TEST_PORTS || '5196,5197').split(',')
const withApk = `http://127.0.0.1:${portWith}`
const withoutApk = `http://127.0.0.1:${portWithout}`
const APK = '/downloads/agrisage-kiem-thu.apk'

function startVite(port, env) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], {
    windowsHide: true,
    stdio: 'pipe',
    env: { ...process.env, VITE_ANDROID_APK_URL: '', VITE_ANDROID_APK_VERSION: '', VITE_ANDROID_APK_SIZE: '', ...env },
  })
  const ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Vite startup timed out')), 20000)
    server.stdout.on('data', (data) => {
      if (data.toString().replace(ANSI_COLOR, '').includes('Local:')) {
        clearTimeout(timeout)
        resolve()
      }
    })
    server.stderr.on('data', (data) => process.stderr.write(data))
    server.on('exit', (code) => {
      clearTimeout(timeout)
      reject(new Error(`Vite exited with ${code}`))
    })
  })
  return { server, ready }
}

const servers = [
  startVite(portWith, { VITE_ANDROID_APK_URL: APK, VITE_ANDROID_APK_VERSION: '1.0.0', VITE_ANDROID_APK_SIZE: '48 MB' }),
  startVite(portWithout, {}),
]
await Promise.all(servers.map((s) => s.ready))

const browser = await chromium.launch({ headless: true, channel: process.env.APP_BROWSER_CHANNEL })
const failures = []
let checks = 0
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; SM-A176B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

// reducedMotion 'reduce' = the app's "none" policy (instant scrolls); 'no-preference' at desktop width = full motion,
// with Lenis smooth scrolling, which takes over native scrolls.
async function session({ width = 1280, height = 900, userAgent, motion = 'reduce' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion, ...(userAgent ? { userAgent } : {}) })
  const errors = []
  const paged = { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 }
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1') {
      if (!url.pathname.startsWith('/api/')) return route.continue()
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(paged) })
    }
    // Weather, map tiles, the hero video, fonts: nothing leaves the machine. The weather section shows its offline state.
    return route.abort()
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(10000)
  return { context, page, errors }
}

async function check(name, fn) {
  try {
    await fn()
    checks++
    console.log(`PASS ${name}`)
  } catch (error) {
    failures.push(`${name}: ${error.message}`)
    console.log(`FAIL ${name}: ${error.message}`)
  }
}

/** The section's top sits just under the fixed header (its scroll-margin-top, 80 px), within a few pixels. */
const landedOnSection = (page) =>
  page.waitForFunction(() => {
    const section = document.getElementById('tai-ung-dung')
    if (!section) return false
    const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0
    return Math.abs(section.getBoundingClientRect().top - margin) <= 12 && window.scrollY > 300
  }, null, { timeout: 15000 })

async function heroButtonScrolls(page, base) {
  await page.goto(base + '/')
  const button = page.locator('main section').first().getByRole('link', { name: 'Tải ứng dụng' })
  await button.waitFor()
  assert.equal(await button.getAttribute('href'), '#tai-ung-dung')
  assert.equal(await page.locator('main section').first().getByRole('link', { name: 'Chẩn đoán AI' }).count(), 0, 'the AI button was replaced')
  assert.equal(await page.evaluate(() => Math.round(window.scrollY)), 0)
  await page.waitForTimeout(800)
  await button.click()
  await landedOnSection(page)
  assert.equal(new URL(page.url()).hash, '', 'the button scrolls without changing the address')
}

const noSideScroll = async (page, what) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 1, `${what} scrolls sideways by ${overflow}px`)
}

{
  const { context, page, errors } = await session()
  await check('home: the Android card offers the APK with its version and size, the iPhone card the Safari steps', async () => {
    await page.goto(withApk + '/')
    const section = page.locator('#tai-ung-dung')
    await section.getByRole('heading', { name: 'AgriSage trên điện thoại' }).waitFor()
    const link = section.getByTestId('apk-download')
    assert.equal(await link.getAttribute('href'), APK)
    assert.notEqual(await link.getAttribute('download'), null)
    await section.getByText('Phiên bản 1.0.0 · 48 MB · tệp .apk').waitFor()
    const iphone = section.getByTestId('app-iphone')
    await iphone.getByText('Thêm vào MH chính').waitFor()
    await iphone.getByText('Ứng dụng riêng cho iPhone đang được phát triển.').waitFor()
    assert.equal(await section.getByText('Máy của bạn').count(), 0, 'a desktop browser is neither phone')
    assert.equal(await section.getByRole('link', { name: 'Chính sách & điều khoản' }).getAttribute('href'), '/chinh-sach')
    assert.deepEqual(errors, [])
  })

  await check('footer "Tải ứng dụng" lands on the section, also from another page', async () => {
    await page.goto(withApk + '/about')
    await page.locator('footer').getByRole('link', { name: 'Tải ứng dụng' }).click()
    await page.waitForURL(withApk + '/#tai-ung-dung')
    await page.waitForFunction(() => {
      const box = document.getElementById('tai-ung-dung')?.getBoundingClientRect()
      return !!box && box.top >= -2 && box.top < 160
    })
  })

  await check('policy page: three parts in order, a table of contents, the update date', async () => {
    await page.locator('footer').getByRole('link', { name: 'Chính sách & điều khoản' }).click()
    await page.waitForURL(withApk + '/chinh-sach')
    await page.getByRole('heading', { level: 1, name: 'Chính sách & điều khoản' }).waitFor()
    assert.equal(await page.evaluate(() => Math.round(window.scrollY)), 0, 'a page without #hash starts at the top')
    const ids = await page.locator('article section[id]').evaluateAll((parts) => parts.map((part) => part.id))
    assert.deepEqual(ids, ['bao-mat', 'dieu-khoan', 'quyen-ung-dung'])
    const toc = page.getByRole('navigation', { name: 'Mục lục' })
    assert.deepEqual(await toc.getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href'))), ['#bao-mat', '#dieu-khoan', '#quyen-ung-dung'])
    await page.getByText('Cập nhật ngày 03/12/2026.', { exact: false }).waitFor()
    await page.getByText('Google (Gemini) hoặc Anthropic (Claude)').waitFor()
    await page.getByText('số tháng miễn lãi tùy hạng tín dụng và có thể bằng 0', { exact: false }).waitFor()
    await page.getByText('lãi trả trễ tính theo số ngày trên gốc quá hạn', { exact: false }).waitFor()
    assert.equal(await page.getByText('AgriSage không tự tính lãi, phí hay tiền phạt.', { exact: false }).count(), 0,
      'Policy must not deny the agreed regular/overdue interest rules')
    await toc.getByRole('link', { name: 'Quyền ứng dụng xin' }).click()
    await page.waitForFunction(() => {
      const box = document.getElementById('quyen-ung-dung')?.getBoundingClientRect()
      return !!box && box.top < 200 && window.scrollY > 300
    })
  })

  await check('a link to /chinh-sach#dieu-khoan opens the page at the terms', async () => {
    await page.goto(withApk + '/chinh-sach#dieu-khoan')
    await page.waitForFunction(() => {
      const box = document.getElementById('dieu-khoan')?.getBoundingClientRect()
      return !!box && box.top >= -2 && box.top < 200 && window.scrollY > 300
    })
  })

  await check('register: the consent links open the terms and the privacy policy in a new tab', async () => {
    await page.goto(withApk + '/register')
    const terms = page.getByRole('link', { name: 'Điều khoản sử dụng' })
    const privacy = page.getByRole('link', { name: 'Chính sách bảo mật' })
    assert.equal(await terms.getAttribute('href'), '/chinh-sach#dieu-khoan')
    assert.equal(await privacy.getAttribute('href'), '/chinh-sach#bao-mat')
    assert.equal(await terms.getAttribute('target'), '_blank')
    assert.equal(await privacy.getAttribute('target'), '_blank')
  })

  await check('home screen icon: manifest (display browser), iPhone icon and title are served', async () => {
    const manifest = await (await page.request.get(withApk + '/manifest.webmanifest')).json()
    assert.equal(manifest.short_name, 'AgriSage')
    assert.equal(manifest.display, 'browser')
    for (const icon of manifest.icons) {
      const res = await page.request.get(withApk + icon.src)
      assert.equal(res.status(), 200, icon.src)
    }
    const touch = await page.request.get(withApk + '/apple-touch-icon.png')
    assert.equal(touch.status(), 200)
    assert.equal(touch.headers()['content-type'], 'image/png')
    await page.goto(withApk + '/')
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), '/manifest.webmanifest')
    assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), '/apple-touch-icon.png')
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'), 'AgriSage')
  })
  await context.close()
}

{
  const { context, page } = await session({ width: 390, height: 844, userAgent: ANDROID_UA })
  await check('Android phone (390 px): its card says "Máy của bạn", no sideways scroll on home and policy', async () => {
    await page.goto(withApk + '/#tai-ung-dung')
    const android = page.getByTestId('app-android')
    await android.getByText('Máy của bạn').waitFor()
    assert.equal(await page.getByTestId('app-iphone').getByText('Máy của bạn').count(), 0)
    await noSideScroll(page, 'home')
    await page.goto(withApk + '/chinh-sach')
    await page.getByRole('heading', { level: 1, name: 'Chính sách & điều khoản' }).waitFor()
    await noSideScroll(page, 'policy page')
  })
  await context.close()
}

{
  const { context, page } = await session({ width: 390, height: 844, userAgent: IPHONE_UA })
  await check('iPhone: its card comes first on wide screens and says "Máy của bạn"', async () => {
    await page.goto(withApk + '/#tai-ung-dung')
    await page.getByTestId('app-iphone').getByText('Máy của bạn').waitFor()
    await page.setViewportSize({ width: 1280, height: 900 })
    const [iphone, android] = await Promise.all([page.getByTestId('app-iphone').boundingBox(), page.getByTestId('app-android').boundingBox()])
    assert.ok(iphone.x < android.x, 'the iPhone card is on the left')
  })
  await context.close()
}

{
  const { context, page, errors } = await session()
  await check('reduced motion: the hero "Tải ứng dụng" button (in place of "Chẩn đoán AI") jumps to the section', async () => {
    await heroButtonScrolls(page, withApk)
    assert.deepEqual(errors, [])
  })
  await context.close()
}

{
  const { context, page, errors } = await session({ width: 1600, height: 900, motion: 'no-preference' })
  await check('full motion (Lenis): /#tai-ung-dung lands on the section, not above or past it', async () => {
    await page.goto(withApk + '/#tai-ung-dung')
    await landedOnSection(page)
    assert.match(await page.evaluate(() => document.documentElement.className), /lenis/, 'Lenis is running')
    await page.waitForTimeout(2800)
    await landedOnSection(page)
  })
  await context.close()
  const second = await session({ width: 1600, height: 900, motion: 'no-preference' })
  await check('full motion (Lenis): the hero button glides to the section', async () => {
    await heroButtonScrolls(second.page, withApk)
    assert.deepEqual([...errors, ...second.errors], [])
  })
  await second.context.close()
}

{
  const { context, page, errors } = await session()
  await check('without an APK address the Android button says "Bản Android sắp có" and offers no file', async () => {
    await page.goto(withoutApk + '/')
    const section = page.locator('#tai-ung-dung')
    await section.getByTestId('apk-coming-soon').waitFor()
    assert.equal(await section.getByTestId('apk-download').count(), 0)
    assert.equal(await section.locator('a[download]').count(), 0)
    assert.deepEqual(errors, [])
  })
  await context.close()
}

await browser.close()
for (const { server } of servers) server.kill()
if (failures.length) {
  console.error(`\n${failures.length} failed, ${checks} passed:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(`\n${checks} passed, 0 failed`)
