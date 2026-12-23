const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  try {
    const p = await b.newPage({ viewport: { width: 926, height: 428 }, hasTouch: true });
    p.on('pageerror', (e) => console.error(e));
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(-800));
    });
    await p.goto('http://127.0.0.1:4173/endless_trophy/');
    await p.click('#newJourney');
    await p.click('#trackTest');
    for (let i = 27; i < 40; i++) {
      await p.selectOption('#teleport', 'yard' + i);
      await p.waitForTimeout(1050);
      await p.screenshot({ path: 'docs/wild/' + i + '.jpg', quality: 84 });
      console.log(i, await p.locator('#zoneName').textContent());
    }
    await p.click('#cam');
    await p.click('#reset');
    console.log('camera', await p.locator('#cam').textContent());
  } finally {
    await b.close();
  }
})();
