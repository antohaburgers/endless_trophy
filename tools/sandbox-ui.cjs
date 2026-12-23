const { chromium } = require('playwright');
(async () => {
  let b = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  });
  try {
    const p = await b.newPage({ viewport: { width: 926, height: 428 }, hasTouch: true });
    p.setDefaultTimeout(30000);
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 320));
    });
    p.on('pageerror', (e) => console.log('ERROR', e.message, e.stack?.slice(0, 200)));
    p.on('dialog', async (d) => {
      console.log('dialog', d.message());
      await d.accept(d.type() === 'prompt' ? 'Rotary test' : undefined);
    });
    await p.addInitScript(() => {
      if (!localStorage.getItem('et-kit'))
        localStorage.setItem(
          'et-kit',
          JSON.stringify({ id: 'jimny', size: 31, rate: 1.25, lift: 0.05, paint: 0x116044 }),
        );
    });
    await p.goto(process.env.TEST_URL || 'http://127.0.0.1:4173/endless_trophy/');
    const snap = async (n) => {
      await p.waitForTimeout(600);
      await p.screenshot({ path: 'docs/sandbox/' + n + '.jpg', quality: 81 });
    };
    await p.click('#newJourney');
    console.log('legacy', await p.locator('#spec').textContent());
    await p.selectOption('#build', 'Jimny Rotary');
    await snap('garage');
    await p.selectOption('#category', 'Engine Lab');
    await snap('engine');
    await p.locator('#bench input:not([type])').first().fill('Rotary test');
    await p.keyboard.press('Tab');
    await p.waitForTimeout(300);
    await p.getByText('＋ Сохранить', { exact: true }).click();
    await p.waitForTimeout(300);
    console.log('stored', await p.evaluate(() => localStorage.getItem('et-engine-1')?.slice(0, 90)));
    for (const v of ['Коробка', 'Передний', 'Задний', 'Колёса', 'Шасси', 'Мои сборки']) {
      await p.selectOption('#category', v);
      console.log(v, await p.locator('#bench input').count());
    }
    const [download] = await Promise.all([
      p.waitForEvent('download'),
      p.locator('#bench button').filter({ hasText: '↓ JSON' }).first().click(),
    ]);
    const file = await download.path();
    await p.selectOption('#car', 'lc');
    console.log('before import', await p.locator('#spec').textContent());
    const [chooser] = await Promise.all([
      p.waitForEvent('filechooser'),
      p.locator('#bench button').filter({ hasText: '↑ JSON' }).first().click(),
    ]);
    await chooser.setFiles(file);
    await p.waitForTimeout(350);
    console.log('roundtrip', await p.locator('#spec').textContent());
    await p.selectOption('#category', 'Быстро');
    for (let [n, v] of [
      ['v8', 'Jimny V8 Extreme'],
      ['expedition', 'LC76 Expedition'],
      ['kamaz', 'Hilux KamAZ Experiment'],
    ]) {
      await p.selectOption('#build', v);
      await snap(n);
    }
    await p.click('#trackTest');
    await snap('hud');
    if (await p.locator('#hook').count()) {
      await p.click('#hook');
      await p.click('#rigging button');
      await snap('anchors');
      console.log('anchors', await p.locator('#anchors button:visible').count());
      await p.locator('#anchors button:visible').first().dispatchEvent('click');
      await p.waitForSelector('#rigging span');
      await snap('line');
      await p.click('#reset');
      console.log('detached', await p.locator('#rigging span').count());
      await snap('reset');
      await p.selectOption('#teleport', 'yard11');
      await p.waitForTimeout(2400);
      await snap('mud');
      await p.click('#pause');
      await p.click('#testSetup');
      await p.waitForSelector('#category');
      console.log('return', await p.locator('#spec').textContent());
    }
  } finally {
    await b.close();
  }
})();
