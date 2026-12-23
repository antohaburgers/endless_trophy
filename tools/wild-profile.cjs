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
      if (m.type() === 'error') console.error(m.text().slice(-800));
    });
    await p.addInitScript(() => localStorage.setItem('et-quality', 'low'));
    await p.goto('http://127.0.0.1:4173/endless_trophy/');
    await p.click('#newJourney');
    await p.click('#trackTest');
    await p.selectOption('#teleport', 'yard27');
    await p.keyboard.down('w');
    console.log(
      'Chromium',
      b.version(),
      await p.evaluate(
        () =>
          new Promise((resolve) => {
            const values = [];
            let first, last;
            function tick(t) {
              if (!first) first = t;
              else values.push(t - last);
              last = t;
              if (t - first < 30000) return requestAnimationFrame(tick);
              values.sort((a, b) => a - b);
              resolve({
                frames: values.length,
                ms: t - first,
                median: values[Math.floor(values.length * 0.5)],
                p95: values[Math.floor(values.length * 0.95)],
                zone: document.querySelector('#zoneName').textContent,
              });
            }
            requestAnimationFrame(tick);
          }),
      ),
    );
    await p.keyboard.up('w');
    await p.click('#pause');
    await p.click('#labFromMenu');
    await p.waitForTimeout(1400);
    await p.click('#pause');
    console.log(
      'save',
      await p.evaluate(() => JSON.parse(localStorage.getItem('endless-trophy.journey.v1'))?.generator),
    );
  } finally {
    await b.close();
  }
})();
