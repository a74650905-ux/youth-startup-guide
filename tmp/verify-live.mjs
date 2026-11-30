/**
 * 라이브 검증 — 뷰포트·콘솔·가로 스크롤·상세 모달·스텝 진단 + 스크린샷.
 * 실행: node tmp/verify-live.mjs
 */
import { chromium } from '/workspace/.tools/pw/node_modules/playwright/index.mjs'

const URL = 'https://a74650905-ux.github.io/youth-startup-guide/?v=v5check'
const OUT = '/workspace/downloads'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})

const report = { viewports: [], consoleErrors: [], pageErrors: [], failedRequests: [], modal: {}, step: {}, screenshots: [] }

const viewports = [
  { name: '1440', width: 1440, height: 900 },
  { name: '768', width: 768, height: 1024 },
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
]

for (const vp of viewports) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 })
  const errors = []
  const pageErrors = []
  const failed = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 200)) })
  page.on('pageerror', (err) => pageErrors.push(String(err).slice(0, 200)))
  page.on('requestfailed', (req) => failed.push(`${req.url().slice(0, 90)} — ${req.failure()?.errorText}`))

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => {
    const pill = document.querySelector('.data-pill')
    return pill && pill.textContent.trim() === '실시간 연동'
  }, { timeout: 90000 }).catch(() => {})

  const metrics = await page.evaluate(() => ({
    pill: document.querySelector('.data-pill')?.textContent.trim(),
    docWidth: document.documentElement.scrollWidth,
    winWidth: window.innerWidth,
    cards: document.querySelectorAll('.notice-card').length,
    kpis: [...document.querySelectorAll('.kpis div')].map((d) => `${d.querySelector('span')?.textContent.trim()}:${d.querySelector('strong')?.textContent.trim()}`),
    minTouch: (() => {
      const nodes = [...document.querySelectorAll('button, a.primary-button, select')].slice(0, 400)
      const small = nodes.filter((n) => { const r = n.getBoundingClientRect(); return r.height > 0 && r.height < 40 })
      return small.slice(0, 5).map((n) => `${n.textContent.trim().slice(0, 12) || n.tagName}:${Math.round(n.getBoundingClientRect().height)}`)
    })(),
    bodyFont: getComputedStyle(document.body).fontSize,
    radius: getComputedStyle(document.querySelector('.notice-card')).borderRadius,
    eyebrow: document.querySelectorAll('.eyebrow').length,
  }))
  report.viewports.push({ ...vp, ...metrics, hScroll: metrics.docWidth > metrics.winWidth, consoleErrors: errors.length, pageErrors: pageErrors.length, failedRequests: failed.length })
  report.consoleErrors.push(...errors)
  report.pageErrors.push(...pageErrors)
  report.failedRequests.push(...failed)

  if (vp.name === '1440') {
    const main = `${OUT}/youth_startup_live_v5_20261201.png`
    await page.screenshot({ path: main, fullPage: false })
    report.screenshots.push(main)

    // 공고 상세 모달: P1 항목(지원 규모·첨부·.ics·사업계획서)
    await page.locator('.notice-card .card-actions button', { hasText: '상세 보기' }).first().click()
    await page.waitForSelector('.modal', { timeout: 15000 })
    report.modal = await page.evaluate(() => {
      const m = document.querySelector('.modal')
      const text = m.textContent
      return {
        title: m.querySelector('h2')?.textContent.trim().slice(0, 40),
        hasFunding: text.includes('지원 규모'),
        hasAttachments: text.includes('첨부 공고문'),
        hwpNote: text.includes('한글(HWP·HWPX)') || text.includes('HWPX'),
        hasExclusion: text.includes('신청 제외 대상'),
        buttons: [...m.querySelectorAll('.modal-actions button, .modal-actions a')].map((b) => b.textContent.trim()),
        attachmentCount: m.querySelectorAll('.attachment-list li').length,
      }
    })
    await page.screenshot({ path: `${OUT}/youth_startup_live_v5_detail_20261201.png`, fullPage: false })
    report.screenshots.push(`${OUT}/youth_startup_live_v5_detail_20261201.png`)
    await page.locator('.modal .icon-button').click()

    // 사업계획서 도우미 탭
    await page.locator('.nav-button', { hasText: '사업계획서 도우미' }).click()
    await page.waitForSelector('.psst-card')
    await page.locator('.bizplan-item').fill('중소기업 채용공고를 한 번에 모아 주는 알림 서비스')
    await page.locator('.bizplan-industry').fill('정보통신·SaaS')
    await page.locator('.bizplan-keywords').fill('B2B, 구독형, 청년 채용')
    await page.locator('.psst-problem').fill('채용공고가 여러 사이트에 흩어져 있어 청년 구직자가 하루 2시간을 공고를 찾는 데 씁니다.')
    await page.waitForTimeout(500)
    const biz = `${OUT}/youth_startup_live_v5_bizplan.png`
    await page.screenshot({ path: biz, fullPage: false })
    report.screenshots.push(biz)
    report.bizplan = await page.evaluate(() => ({
      sections: document.querySelectorAll('.psst-card').length,
      progress: document.querySelector('.bizplan-progress')?.textContent.trim(),
      promptHasItem: document.querySelector('.bizplan-prompt')?.value.includes('채용공고'),
      stored: Boolean(localStorage.getItem('ysa.bizplan.v1')),
      footerButtons: [...document.querySelectorAll('.bizplan-footer-actions button')].map((b) => b.textContent.trim()),
    }))

    // 스텝형 진단
    await page.locator('.nav-button', { hasText: '공고 찾기' }).click()
    await page.locator('button', { hasText: '스텝형으로 진단하기' }).click()
    await page.waitForSelector('.step-modal')
    report.step = await page.evaluate(() => ({
      progress: document.querySelector('.step-progress')?.textContent.trim(),
      nextDisabled: [...document.querySelectorAll('.step-actions button')].find((b) => b.textContent.includes('다음'))?.disabled,
      hasAgeField: Boolean(document.querySelector('.step-age')),
    }))
    await page.screenshot({ path: `${OUT}/youth_startup_live_v5_step_20261201.png`, fullPage: false })
    report.screenshots.push(`${OUT}/youth_startup_live_v5_step_20261201.png`)
    await page.locator('.step-actions button', { hasText: '취소' }).click()

    // 인쇄 대상 지정 시 인쇄용 CSS 적용 확인 (DOM 상태만)
    report.printCss = await page.evaluate(() => {
      const sheet = [...document.styleSheets].some((s) => {
        try { return [...s.cssRules].some((r) => r.type === CSSRule.MEDIA_RULE && r.conditionText.includes('print')) } catch { return false }
      })
      return sheet
    })
  }

  if (vp.name === '390') {
    await page.screenshot({ path: `${OUT}/youth_startup_live_v5_mobile_390_20261201.png`, fullPage: false })
    report.screenshots.push(`${OUT}/youth_startup_live_v5_mobile_390_20261201.png`)
    await page.locator('.nav-button', { hasText: '사업계획서 도우미' }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${OUT}/youth_startup_live_v5_mobile_bizplan_20261201.png`, fullPage: false })
    report.screenshots.push(`${OUT}/youth_startup_live_v5_mobile_bizplan_20261201.png`)
  }

  await page.close()
}

await browser.close()
console.log(JSON.stringify(report, null, 1))
