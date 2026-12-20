// Portable CI entry point for a single checkout; never calls a Backend/Dev API.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import net from 'node:net'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(readFileSync(new URL('./plan.json', import.meta.url), 'utf8'))
const available = readdirSync(path.join(root, 'scripts')).filter(n => /^test-.*\.mjs$/.test(n) && !/real-api|test-local-/.test(n)).map(n => 'scripts/' + n).sort()
const ignore = /(^|\/)(docs|artifacts|build|node_modules|\.dart_tool|__pycache__)(\/|$)|\.md$/i
export function planTests(paths, { smoke = true } = {}) {
  const business = [...new Set(paths.map(p => p.replaceAll('\\', '/').replace(/^\.\//, '')))]
    .filter(p => !ignore.test(p) && !p.startsWith('testing/') && !p.startsWith('.github/'))
  const areas = Object.entries(manifest.areas).filter(([, pattern]) => business.some(p => new RegExp(pattern, 'i').test(p))).map(([a]) => a)
  const wide = business.some(p => new RegExp(manifest.sharedPattern, 'i').test(p) || !Object.values(manifest.areas).some(pattern => new RegExp(pattern, 'i').test(p)))
  let selected = wide ? [...available] : available.filter(p => areas.some(a => new RegExp(manifest.areas[a], 'i').test(p)))
  for (const area of areas) selected.push(...(manifest.dependencies?.[area] || []))
  const target = [...new Set(selected)].sort()
  return smoke ? [...new Set([...manifest.smoke, ...target])] : target
}

function changes() {
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const paths = [...git(['diff', '--no-renames', '--name-only', '-z', 'HEAD']).split('\0'), ...git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0')]
  const base = process.env.CI_BASE_SHA
  if (base && !/^0+$/.test(base)) {
    const ancestor = git(['merge-base', base, 'HEAD']).trim()
    paths.push(...git(['diff', '--no-renames', '--name-only', '-z', ancestor, 'HEAD']).split('\0'))
  } else if (process.env.GITHUB_ACTIONS === 'true') {
    // First push has no before SHA: all application files are affected.
    paths.push(...git(['ls-files', '-z', 'src', 'public']).split('\0'))
  }
  return paths.filter(Boolean)
}

function child(argv, env, log) {
  return new Promise((resolve, reject) => {
    const process = spawn(argv[0], argv.slice(1), { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    process.stdout.on('data', d => { output += d.toString(); log?.(d) })
    process.stderr.on('data', d => { output += d.toString(); log?.(d) })
    process.on('error', reject)
    process.on('close', code => resolve({ code, output }))
  })
}

export async function runScripts(scripts, { run = child, startServer = true } = {}) {
  const results = []
  const env = { ...process.env }
  let server
  let port
  try {
    const needsServer = scripts.some(p => { const s = readFileSync(path.join(root, p), 'utf8'); return s.includes('chromium') && !/\bspawn\(/.test(s) })
    if (needsServer && startServer) {
      port = await new Promise((resolve, reject) => { const s = net.createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) }) })
      server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, env, windowsHide: true, stdio: 'ignore' })
      server.on('error', () => {})
      let ready = false
      for (let n = 0; n < 100; n++) {
        if (server.exitCode !== null) throw new Error('Local Vite exited')
        try { const r = await fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(300) }); if (r.ok) { ready = true; break } } catch {}
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      if (!ready) throw new Error('Local Vite readiness timeout')
    }
    for (const script of new Set(scripts)) {
      const source = readFileSync(path.join(root, script), 'utf8')
      const taskEnv = { ...env }
      const selfHosting = /\bspawn\(/.test(source)
      const localPort = port && !selfHosting ? port : await new Promise((resolve, reject) => { const s = net.createServer(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) }) })
      for (const [, key] of source.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        if (key.endsWith('BROWSER_CHANNEL')) taskEnv[key] = env.UI_BROWSER_CHANNEL || 'chrome'
        if (key.endsWith('PLAYWRIGHT_MODULE') && env.UI_PLAYWRIGHT_MODULE) taskEnv[key] = env.UI_PLAYWRIGHT_MODULE
        if (key.endsWith('TEST_URL')) taskEnv[key] = `http://127.0.0.1:${localPort}`
      }
      const start = performance.now()
      const result = await run([process.execPath, script], taskEnv)
      results.push({ script, status: result.code === 0 ? 'PASS' : 'FAIL', seconds: (performance.now() - start) / 1000, output: result.output })
    }
    return results
  } finally { server?.kill() }
}

async function main() {
  const args = process.argv.slice(2)
  const explicit = args.indexOf('--paths')
  const paths = explicit < 0 ? changes() : args.slice(explicit + 1).filter(s => !s.startsWith('--'))
  const scripts = planTests(paths, { smoke: !args.includes('--no-smoke') })
  if (!args.includes('--run')) { console.log(JSON.stringify({ paths, scripts, status: 'NOT RUN' })); return }
  const results = await runScripts(scripts)
  const target = path.join(root, 'test-results', 'ci.json')
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, JSON.stringify({ paths, results }, null, 2))
  for (const row of results) {
    console.log(row.status, row.script, row.seconds.toFixed(3) + 's')
    if (row.status === 'FAIL') console.error(row.output)
  }
  if (results.some(r => r.status === 'FAIL')) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}
