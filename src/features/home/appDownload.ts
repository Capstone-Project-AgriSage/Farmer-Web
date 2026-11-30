/**
 * Where farmers download the Android app. The deployment decides, at build time:
 * - VITE_ANDROID_APK_URL: the APK's address, e.g. /downloads/agrisage-nong-dan.apk when the file sits next to the web
 *   (public/downloads is not committed: the APK is copied there when the web is deployed). Empty = not published yet,
 *   the button says "Sắp có" instead of offering a file that is not there.
 * - VITE_ANDROID_APK_VERSION, VITE_ANDROID_APK_SIZE: shown under the button when set (e.g. "1.0.0", "48 MB").
 */
const read = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export const androidApk = {
  url: read(import.meta.env.VITE_ANDROID_APK_URL),
  version: read(import.meta.env.VITE_ANDROID_APK_VERSION),
  size: read(import.meta.env.VITE_ANDROID_APK_SIZE),
}
