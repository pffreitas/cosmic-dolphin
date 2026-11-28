async page => {
  const base = new URL(page.url()).origin;
  const results = [];
  const errors = [];
  const images = [];
  const device = await page.context().newCDPSession(page);
  page.on('pageerror', error => errors.push(String(error)));
  page.on('request', request => { if (/own-multi\.example\/hero|long-source.*\.(png|jpe?g)|hero\.jpg/.test(request.url())) images.push(request.url()); });
  for (const width of [320, 390, 1280]) {
    for (const scale of [1, 2]) {
      for (const theme of ['light', 'dark']) {
        for (const scope of ['for_you', 'following', 'unread']) {
          await page.setViewportSize({ width: Math.floor(width / scale), height: Math.floor(1000 / scale) });
          await device.send("Emulation.setDeviceMetricsOverride", { width: Math.floor(width / scale), height: Math.floor(1000 / scale), deviceScaleFactor: scale, mobile: false });
          await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
          await page.goto(`${base}/dev/home?parity=1&state=row-cases&scope=${scope}`);
          await page.locator('[data-home-row="bookmark:own-multi"]').waitFor();
          await page.evaluate(({ scale, theme }) => { document.documentElement.classList.toggle('dark', theme === 'dark'); document.body.style.zoom = ''; }, { scale, theme });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForFunction(({ scale, width }) => window.devicePixelRatio === scale && innerWidth === Math.floor(width / scale), { scale, width });
          await page.getByText(/updated /).first().waitFor();
          const findings = await page.evaluate(({ width, scale }) => {
            const issues = [];
            const rows = [...document.querySelectorAll('[data-home-row^="bookmark:"]')];
            const rect = node => node.getBoundingClientRect();
            const channel = x => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
            const rgb = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
            const luminance = color => color.map(channel).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
            const background = node => { for (let n = node; n; n = n.parentElement) { const value = getComputedStyle(n).backgroundColor; if (value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') return rgb(value); } return [255, 255, 255]; };
            const contrast = node => { const style = getComputedStyle(node); const bg = background(node); let opacity = 1; for (let n = node; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity); const fg = rgb(style.color).map((value, i) => value * opacity + bg[i] * (1 - opacity)); const a = luminance(fg), b = luminance(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
            const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
            for (const row of rows) {
              const key = row.dataset.homeRow;
              if (row.querySelector('img')) issues.push(`${key}: content image`);
              const title = row.querySelector('h3');
              const source = row.querySelector(':scope > div:first-child');
              if (!title || !source || rect(source).bottom > rect(title).top + 5) issues.push(`${key}: source/title order`);
              for (const text of row.querySelectorAll('h3,p')) {
                const style = getComputedStyle(text);
                if (style.overflow === 'hidden' || style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '') issues.push(`${key}: clipped text`);
                if (text.scrollWidth > text.clientWidth + 1) issues.push(`${key}: text overflow`);
                if (contrast(text) < 4.49) issues.push(`${key}: text contrast ${contrast(text).toFixed(2)}/4.5`);
              }
              const controls = [...row.querySelectorAll('button,a')];
              const target = width / scale <= 640 ? 44 : 32;
              for (const control of controls) {
                const box = rect(control);
                const ratio = contrast(control);
                const required = control.textContent.trim() ? 4.5 : 3;
                if (ratio < required - 0.01) issues.push(`${key}: contrast ${ratio.toFixed(2)}/${required} ${control.getAttribute('aria-label') || control.textContent}`);
                if (box.height + 1 < target) issues.push(`${key}: target height ${box.height}/${target} ${control.getAttribute('aria-label') || control.textContent}`);
                if (box.width + 1 < target) issues.push(`${key}: target width ${box.width}/${target} ${control.getAttribute('aria-label') || control.textContent}`);
                if (box.right > width / scale + 1 || box.left < -1) issues.push(`${key}: control outside viewport`);
              }
              const footer = [...row.querySelectorAll(':scope > div')].at(-1);
              const buttons = [...footer.querySelectorAll('button')];
              for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) if (overlap(rect(buttons[i]), rect(buttons[j]))) issues.push(`${key}: overlapping footer controls`);
              const expand = row.querySelector('[aria-expanded][aria-controls]');
              if (expand && buttons[0] !== expand) issues.push(`${key}: Expand is not first`);
            }
            const longSource = document.querySelector('[data-home-row="bookmark:long-source"] > div:first-child');
            const domain = longSource?.querySelector('a');
            const age = longSource?.querySelector('span:last-child');
            if (domain && age && Math.abs((rect(domain).top + rect(domain).bottom) / 2 - (rect(age).top + rect(age).bottom) / 2) > 8) issues.push('long source: age alignment');
            return { rows: rows.length, issues };
          }, { width, scale });
          const expand = page.locator('[data-home-row="bookmark:own-multi"] button[aria-controls]');
          await expand.click();
          if (await expand.getAttribute('aria-expanded') !== 'true') findings.issues.push('Expand did not change state');
          const full = await page.locator('[data-home-row="bookmark:own-multi"]').textContent();
          if (!full.includes('Short, frequent visits mattered more than the number of parked cars.')) findings.issues.push('Expanded brief is incomplete');
          await page.locator('[data-home-row="bookmark:own-multi"] a').first().focus();
          const keyboard = await page.locator('[data-home-row="bookmark:own-multi"]').evaluate(row => [...row.querySelectorAll('a,button')].filter(control => !control.disabled).map(control => control.getAttribute('aria-label') || control.textContent));
          for (const expected of keyboard.slice(1)) {
            await page.keyboard.press('Tab');
            const focus = await page.evaluate(() => ({ name: document.activeElement.getAttribute('aria-label') || document.activeElement.textContent, shadow: getComputedStyle(document.activeElement).boxShadow }));
            if (focus.name !== expected) findings.issues.push(`Keyboard order: expected ${expected}, got ${focus.name}`);
            if (focus.shadow === 'none') findings.issues.push(`Missing keyboard focus ring: ${expected}`);
          }
          await expand.focus();
          await page.keyboard.press('Enter');
          if (await expand.getAttribute('aria-expanded') !== 'false') findings.issues.push('Keyboard Collapse failed');
          await page.keyboard.press('Space');
          if (await expand.getAttribute('aria-expanded') !== 'true') findings.issues.push('Keyboard Expand failed');
          results.push({ width, scale, theme, scope, ...findings });
          if (scope === 'for_you' && [390, 1280].includes(width)) await page.screenshot({ path: `/tmp/headline-brief-web-${width}-${theme}-${scale}.png`, fullPage: true });
        }
      }
    }
  }
  const states = [];
  await device.send('Emulation.clearDeviceMetricsOverride');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light' });
  for (const state of ['populated', 'row-cases', 'paging', 'loading', 'new-user', 'empty-scope', 'error', 'offline']) {
    await page.goto(`${base}/dev/home?state=${state}`);
    await page.getByText('Dev · Home states', { exact: true }).waitFor();
    const findings = await page.evaluate(state => {
      const issues = [];
      const rows = document.querySelectorAll('[data-home-row^="bookmark:"]');
      if (['new-user', 'empty-scope', 'loading'].includes(state) && rows.length) issues.push('Unexpected bookmark rows');
      if (!['new-user', 'empty-scope', 'loading'].includes(state) && !rows.length) issues.push('Missing loaded bookmark rows');
      if (state === 'loading' && !document.querySelector('[aria-busy="true"]')) issues.push('Missing busy state');
      if (state === 'new-user' && !document.querySelector('input')) issues.push('Missing capture input');
      if (state === 'error' && ![...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Retry')) issues.push('Missing Retry');
      if (state === 'offline' && !document.body.textContent.includes("You're offline.")) issues.push('Missing offline notice');
      if ([...rows].some(row => row.querySelector('img'))) issues.push('Content image');
      return { state, rows: rows.length, issues };
    }, state);
    states.push(findings);
  }
  const failures = [...results, ...states].filter(result => result.issues.length);
  return { proof: 'Actual development Home components with shared synthetic inputs. Chromium device metrics use the reduced CSS viewport and pixel scale equivalent to browser zoom.', cases: results.length, results, states, failures: failures.length, errors, contentImageRequests: images };
}
