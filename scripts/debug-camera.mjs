import puppeteer from 'puppeteer'

async function debugCamera() {
  const browser = await puppeteer.launch({
    headless: false,
    defaultViewport: { width: 1280, height: 720 },
    protocolTimeout: 120000,
  })

  const page = await browser.newPage()
  await page.goto('http://localhost:3000/stream', { waitUntil: 'networkidle2', timeout: 30000 })
  console.log('Page loaded. Waiting 6s for SSE data...')
  await new Promise(r => setTimeout(r, 6000))

  const animaData = await page.evaluate(() => {
    const debugEl = document.querySelector('.absolute.top-4.right-4')
    const debugText = debugEl ? debugEl.innerText : 'no debug'
    const canvas = document.querySelector('canvas')
    return {
      debugText,
      canvasSize: canvas ? `${canvas.width}x${canvas.height}` : 'none',
    }
  })
  console.log('\nDebug:', animaData.debugText)
  console.log('Canvas:', animaData.canvasSize)

  // Track camera over 30 ticks (~60 seconds) to see mode changes
  const modes = new Set()
  for (let i = 0; i < 30; i++) {
    const info = await page.evaluate(() => {
      const el = document.querySelector('.absolute.top-4.right-4')
      return el ? el.innerText : '?'
    })
    const line = info.replace(/\n/g, ' | ')
    console.log(`\nTick ${i + 1}:`, line)

    // Extract mode
    const modeMatch = line.match(/Mode:\s*(\S+)/)
    if (modeMatch) modes.add(modeMatch[1])

    // Screenshot at key moments
    if (i === 0 || i === 14 || i === 29) {
      await page.screenshot({ path: `scripts/cam-${i}.png` })
      console.log(`  -> Screenshot saved: cam-${i}.png`)
    }
    await new Promise(r => setTimeout(r, 2000))
  }

  console.log('\n=== SUMMARY ===')
  console.log('Modes seen:', [...modes].join(', '))
  await browser.close()
  console.log('Done!')
}

debugCamera().catch(console.error)
