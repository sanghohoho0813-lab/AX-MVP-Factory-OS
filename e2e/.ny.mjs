import { chromium } from 'playwright'
import { seedScript } from './seed.mjs'
const BASE = process.argv[2]; const OUT = process.argv[3]; const NOW = process.argv[4] ?? '2027-01-04T09:00:00+09:00'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
await ctx.clock.install({ time: new Date(NOW) })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)))
await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await p.evaluate(seedScript())
const paths = ['/', '/journal', '/journal?view=month', '/ops/clients', '/ops/clients/cli_mirae', '/ops/clients/cli_mirae?tab=fees', '/sales/board', '/money', '/money?tab=cost', '/ops/decide', '/marketing', '/marketing/threads', '/marketing/plan', '/tools/tax?m=calc&c=t2', '/tools/tax?m=calc&c=t1', '/tools/tax?m=basis', '/tools/employment?m=roster', '/tools/employment', '/tools/policy-funding', '/tools/startup-tax', '/tools/labcare', '/tools/grants', '/tools/certification', '/settings', '/me', '/guide']
for (const u of paths) {
  await p.goto(BASE + u, { waitUntil: 'networkidle' }).catch(() => {})
  await p.waitForTimeout(500)
  const name = u.replace(/[^a-z0-9]+/gi, '_') || 'home'
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
  const t = await p.evaluate(() => document.querySelector('main')?.innerText ?? '')
  const hits = t.split('\n').filter((l) => /202[678]|올해|작년|내년|이번 달|지난달|1월|12월/.test(l)).map((l) => l.trim().slice(0, 140))
  console.log(`== ${u}\n   ${[...new Set(hits)].slice(0, 14).join('\n   ')}`)
}
console.log('ERR', errs)
await b.close()
