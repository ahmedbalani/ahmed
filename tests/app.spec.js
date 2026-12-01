const { test, expect } = require('@playwright/test');

const PROGRAMS = {
  plan: ['push', 'pull', 'legs', 'upper', 'lower'],
  classic: ['chest', 'back', 'shoulders', 'leg', 'arms'],
};

// Fresh phone every test: no saved logs. YouTube is blocked so tests don't depend on it.
test.beforeEach(async ({ page }) => {
  await page.route(/youtube(-nocookie)?\.com/, r => r.abort());
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.goto('./');
});

test.afterEach(async ({ page }) => {
  expect(page.errors, 'JavaScript errors on the page').toEqual([]);
});

test('app opens with all 5 day tabs', async ({ page }) => {
  await expect(page).toHaveTitle(/Lift/);
  const tabs = page.locator('#tabs .tab');
  await expect(tabs).toHaveCount(5);
  // Brand-new phone, no history: should start on Push.
  await expect(page.locator('#tabs .tab.on')).toHaveAttribute('data-day', 'push');
});

test('program rules: every exercise is 4 sets; every My 5-Day Plan exercise has a form video', async ({ page }) => {
  const problems = await page.evaluate(() => {
    const out = [];
    for (const d of ALL_DAYS) for (const ex of d.ex) {
      if (ex.sets !== 4) out.push(`${ex.name}: ${ex.sets} sets (should be 4)`);
      if (!(ex.lo <= ex.hi)) out.push(`${ex.name}: bad rep range ${ex.lo}-${ex.hi}`);
    }
    for (const d of PROGS.plan.days) for (const ex of d.ex) if (!VID[ex.id]) out.push(`${ex.name}: no video`);
    Object.keys(VID).forEach(id => { if (!ALL_DAYS.some(d => d.ex.some(e => e.id === id))) out.push(`video for unknown exercise ${id}`); });
    const ids = ALL_DAYS.flatMap(d => d.ex.map(e => e.id));
    ids.filter((id, i) => ids.indexOf(id) !== i).forEach(id => out.push(`duplicate id ${id}`));
    return out;
  });
  expect(problems).toEqual([]);
});

for (const [pg, keys] of Object.entries(PROGRAMS)) for (const key of keys) {
  test(`${pg} / ${key} day: every exercise opens with log boxes, muscle map and video`, async ({ page }) => {
    await page.locator(`[data-prog="${pg}"]`).click();
    await page.locator(`[data-day="${key}"]`).click();
    await expect(page.locator('#tabs .tab.on')).toHaveAttribute('data-day', key);

    const heads = page.locator('#day [data-open]');
    const n = await heads.count();
    expect(n).toBeGreaterThan(0);

    for (let i = 0; i < n; i++) {
      await page.locator('#day [data-open]').nth(i).click();
      const body = page.locator('#day .card .body');
      await expect(body).toHaveCount(1);
      await expect(body.locator('.set')).toHaveCount(4);
      await expect(body.locator('svg').first()).toBeVisible();          // muscle map
      await expect(body.locator('.video iframe, .ytsearch')).toHaveCount(1); // form video (or YouTube search link)
      await page.locator('#day [data-open]').nth(i).click();            // close it
      await expect(body).toHaveCount(0);
    }
  });
}

test('logging a set starts the rest timer, updates progress, and survives a reload', async ({ page }) => {
  await page.locator('[data-day="push"]').click();
  await page.locator('#day [data-open]').first().click(); // Barbell Bench Press

  const set1 = page.locator('#day .set').first();
  await set1.locator('[data-f=w]').fill('135');
  await set1.locator('[data-f=r]').fill('8');
  await set1.locator('.ck').click();

  await expect(page.locator('#day .set').first()).toHaveClass(/ok/);
  await expect(page.locator('#timer')).toHaveClass(/show/);
  await expect(page.locator('#tlabel')).toContainText('set 2 next');
  await expect(page.locator('.prog')).toContainText('1 / 28 sets today');

  await page.reload();
  await page.locator('[data-day="push"]').click();
  await page.locator('#day [data-open]').first().click();
  await expect(page.locator('#day .set').first()).toHaveClass(/ok/);
  await expect(page.locator('.prog')).toContainText('1 / 28 sets today');
});

test('tapping ✓ on an empty set uses the target reps', async ({ page }) => {
  await page.locator('#day [data-open]').first().click();
  // First time ever: reps box shows the target as a hint, so ✓ uses it.
  await page.locator('#day .set .ck').first().click();
  await expect(page.locator('#day .set').first()).toHaveClass(/ok/);
});

test('hitting the top of the rep range on every set says to add weight next time', async ({ page }) => {
  // Fake last week's bench: 4 sets of 8 (top of 6-8).
  await page.evaluate(() => {
    const id = DAYS[0].ex[0].id;
    const s = Array(4).fill(0).map(() => ({ w: '135', r: '8', ok: true }));
    localStorage.setItem('lift5Logs', JSON.stringify({ [id]: [{ d: '2026-01-01', t: 1, s }] }));
  });
  await page.reload();
  await page.locator('[data-day="push"]').click();
  await page.locator('#day [data-open]').first().click();
  await expect(page.locator('#day .tip')).toContainText('add a little weight');
  await expect(page.locator('#day .last')).toContainText('135×8');
});

test('rest timer +30s and Done buttons work', async ({ page }) => {
  await page.locator('#day [data-open]').first().click();
  await page.locator('#day .set .ck').first().click();
  await expect(page.locator('#timer')).toHaveClass(/show/);
  const before = await page.locator('#tclock').textContent();
  await page.locator('#tplus').click();
  const toSec = t => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
  expect(toSec(await page.locator('#tclock').textContent())).toBeGreaterThan(toSec(before));
  await page.locator('#tskip').click();
  await expect(page.locator('#timer')).not.toHaveClass(/show/);
});

test('Save backup downloads a JSON file with your logs', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit handles file downloads differently');
  await page.locator('#day [data-open]').first().click();
  await page.locator('#day .set .ck').first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#bkbtn').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.json$/);
  const data = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
  expect(JSON.stringify(data)).toContain('barbell-bench-press');
});

test('fits an iPhone screen (no sideways scrolling)', async ({ page }) => {
  await page.locator('#day [data-open]').first().click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test.describe('backups', () => {
  const oneLog = () => {
    const id = DAYS[0].ex[0].id;
    localStorage.setItem('lift5Logs', JSON.stringify({ [id]: [{ d: '2026-01-01', t: 1, s: [{ w: '135', r: '8', ok: true }] }] }));
  };

  test('no reminder before anything is logged', async ({ page }) => {
    await expect(page.locator('#bkwarn')).toBeHidden();
  });

  test('reminds you when you have logs but no backup, and the button backs up', async ({ page, browserName }) => {
    await page.evaluate(oneLog);
    await page.reload();
    await expect(page.locator('#bkwarn')).toBeVisible();
    await expect(page.locator('#bkwarn')).toContainText("haven't saved a backup");
    test.skip(browserName === 'webkit', 'WebKit handles file downloads differently');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#bkwarnbtn').click()]);
    expect(dl.suggestedFilename()).toMatch(/\.json$/);
    await expect(page.locator('#bkwarn')).toBeHidden();
  });

  test('reminds you when the last backup is over a week old', async ({ page }) => {
    await page.evaluate(oneLog);
    await page.evaluate(() => localStorage.setItem('lift5LastBackup', JSON.stringify('2020-01-01')));
    await page.reload();
    await expect(page.locator('#bkwarn')).toContainText('days ago');
  });

  test('inside the iPhone app: auto-saves after logging, no reminder, and restores when storage is empty', async ({ page }) => {
    // Pretend to be the iPhone app: record what the page sends to it.
    await page.addInitScript(() => {
      window.__sent = [];
      window.webkit = { messageHandlers: { lift: { postMessage: m => {
        window.__sent.push(m);
        if (m.type === 'autosave') setTimeout(() => window.liftAutosaved(), 0);
      } } } };
    });
    await page.reload();
    const ready = await page.evaluate(() => window.__sent.find(m => m.type === 'ready'));
    expect(ready).toEqual({ type: 'ready', empty: true });

    await page.locator('#day [data-open]').first().click();
    await page.locator('#day .set .ck').first().click();
    await expect.poll(() => page.evaluate(() => window.__sent.filter(m => m.type === 'autosave').length)).toBeGreaterThan(0);
    const saved = await page.evaluate(() => JSON.parse(window.__sent.filter(m => m.type === 'autosave').pop().json));
    expect(Object.keys(saved.logs)).toContain('push-barbell-bench-press');
    await expect(page.locator('#bkinfo')).toContainText('Auto-saved');
    await expect(page.locator('#bkwarn')).toBeHidden();

    // Storage wiped → the app hands the backup back.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate(j => window.liftRestore(j), JSON.stringify(saved));
    await page.locator('[data-day="push"]').click();
    await expect(page.locator('.prog')).toContainText('1 / 28 sets today');
  });
});

test('iPhone app offline copy is the same as the website', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone-chrome', 'file check only needs to run once');
  const fs = require('fs'), path = require('path');
  const root = path.join(__dirname, '..');
  const site = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'iOS/Lift/index.html'), 'utf8');
  expect(app === site, 'iOS/Lift/index.html is out of date — copy index.html over it').toBe(true);
});

test('switching to the Classic Split shows its 5 muscle-group days and is remembered', async ({ page }) => {
  await page.locator('[data-prog="classic"]').click();
  await expect(page.locator('[data-prog="classic"]')).toHaveClass(/on/);
  await expect(page.locator('#tabs .tab')).toHaveCount(5);
  await expect(page.locator('#tabs .tab.on')).toHaveAttribute('data-day', 'chest');
  await expect(page.locator('#sched')).toContainText('Arms');
  await page.locator('#day [data-open]').first().click();
  await page.locator('#day .set .ck').first().click();
  await expect(page.locator('.prog')).toContainText('1 / 24 sets today');
  await page.reload();
  await expect(page.locator('[data-prog="classic"]')).toHaveClass(/on/);
  await expect(page.locator('.prog')).toContainText('1 / 24 sets today');
  // Back to the old plan: its logs are separate and untouched.
  await page.locator('[data-prog="plan"]').click();
  await expect(page.locator('#tabs .tab.on')).toHaveAttribute('data-day', 'push');
  await expect(page.locator('.prog')).toContainText('0 / 28 sets today');
});

test.describe('food', () => {
  const USDA = { foods: [
    { fdcId: 171477, description: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', dataType: 'SR Legacy',
      foodNutrients: [{ nutrientId: 1008, value: 165 }, { nutrientId: 1003, value: 31.02 }, { nutrientId: 1004, value: 3.57 }, { nutrientId: 1005, value: 0 }] },
    { fdcId: 999, description: 'GRILLED CHICKEN STRIPS', dataType: 'Branded', brandOwner: 'ACME FOODS', servingSize: 84, servingSizeUnit: 'GRM', householdServingFullText: '3 oz',
      foodNutrients: [{ nutrientId: 1008, value: 130 }, { nutrientId: 1003, value: 23 }, { nutrientId: 1004, value: 3 }, { nutrientId: 1005, value: 2 }] },
  ] };
  const OFF = { status: 1, product: { code: '0123456789012', product_name: 'Greek Yogurt', brands: 'Fage,Other',
    serving_size: '170 g', serving_quantity: 170, nutriments: { 'energy-kcal_100g': 59, proteins_100g: 10.3, carbohydrates_100g: 3.6, fat_100g: 0.4 } } };
  const quickAdd = async (page, name, kcal, opts = {}) => {
    await page.locator(opts.meal ? `[data-fmeal="${opts.meal}"]` : '[data-fab]').click();
    const q = page.locator('[data-fform=quick]');
    if (name) await q.locator('[name=n]').fill(name);
    await q.locator('[name=k]').fill(String(kcal));
    if (opts.p) await q.locator('[name=p]').fill(String(opts.p));
    await q.locator('button').click();
  };
  const search = async (page, text, meal) => {
    await page.locator(meal ? `[data-fmeal="${meal}"]` : '[data-fab]').click();
    await page.locator('#fq').fill(text);
    await page.locator('[data-fform=search] button').click();
  };

  test.beforeEach(async ({ page }) => {
    await page.route(/api\.nal\.usda\.gov/, r => r.fulfill({ json: USDA }));
    await page.route(/openfoodfacts\.org/, r => r.fulfill({ json: r.request().url().includes('0123456789012') ? OFF : { status: 0 } }));
    await page.locator('.bnav [data-view="food"]').click();
  });

  test('Today screen: week strip, calories, macros, 4 meals, habits, weight, notes', async ({ page }) => {
    await expect(page.locator('.fttl h2')).toHaveText('Today');
    await expect(page.locator('.wkd')).toHaveCount(7);
    await expect(page.locator('.flame b')).toHaveText('0');
    await expect(page.locator('.m3')).toHaveCount(3);
    await expect(page.locator('.mcard')).toHaveCount(4);
    await expect(page.locator('.logbtn')).toHaveCount(4);
    await expect(page.locator('.sech h3')).toHaveText(['Meals', 'Healthy habits', 'Weight', 'Notes']);
    await expect(page.locator('header')).toBeHidden();
  });

  test('targets come from height, age and weight', async ({ page }) => {
    await expect(page.locator('.setup')).toBeVisible();
    await page.locator('[data-fsheet=settings]').first().click();
    const f = page.locator('[data-fform=prof]');
    await f.locator('[name=age]').fill('30');
    await f.locator('[name=ft]').fill('5');
    await f.locator('[name=inch]').fill('10');
    await f.locator('[name=w]').fill('180');
    await f.locator('[name=gw]').fill('190');
    await f.locator('button').click();
    // Mifflin-St Jeor: 10*81.65 + 6.25*177.8 - 150 + 5 = 1782 → ×1.55 ≈ 2760, +400 = 3160; protein 0.8×180 = 144
    await expect(page.locator('.calrow')).toContainText('0 cal / 3,160');
    await expect(page.locator('.calrow')).toContainText('3,160 left');
    await expect(page.locator('.m3').nth(2)).toContainText('0 g / 144');
    await expect(page.locator('[data-fopen=weight]')).toContainText('Goal weight: 190 lbs');
    await page.reload();
    await expect(page.locator('#fview')).toBeVisible();      // remembers the Today screen
    await expect(page.locator('.calrow')).toContainText('3,160');
  });

  test('search, add 150 g, survives reload, then delete', async ({ page }) => {
    await search(page, 'chicken breast');
    await expect(page.locator('[data-fpick]')).toHaveCount(2);
    await expect(page.locator('[data-fpick]').first()).toContainText('Chicken, broilers');   // generic food listed before brands
    await page.locator('[data-fpick]').first().click();
    await page.locator('#famt').fill('150');
    await expect(page.locator('#ftot')).toContainText('248 cal · 46.5 g protein');
    await page.locator('[data-fadd]').click();
    await expect(page.locator('.sheet')).toHaveCount(0);
    await expect(page.locator('.calrow')).toContainText('248 cal');
    await page.reload();
    await expect(page.locator('.fe')).toHaveCount(1);
    await expect(page.locator('.fe')).toContainText('150 g · 248 cal');
    await page.locator('[data-fab]').click();
    await expect(page.locator('[data-frecent]')).toHaveCount(1);                            // shows in Recent
    await page.locator('.shh [data-fsheetclose]').click();
    await page.locator('[data-fdel]').click();
    await expect(page.locator('.fe')).toHaveCount(0);
  });

  test('Log under a meal adds to that meal', async ({ page }) => {
    await search(page, 'chicken', 'Snacks');
    await expect(page.locator('.shh b')).toHaveText('Add food to Snacks');
    await page.locator('[data-fpick]').first().click();
    await expect(page.locator('[data-fadd]')).toHaveText('Add to Snacks');
    await page.locator('[data-fadd]').click();
    await expect(page.locator('.mcard').nth(3).locator('.fe')).toHaveCount(1);
  });

  test('branded food can be added by serving', async ({ page }) => {
    await search(page, 'chicken strips');
    await page.locator('[data-fpick]').nth(1).click();
    await expect(page.locator('#funit')).toHaveValue('serving');
    await page.locator('#famt').fill('2');
    await expect(page.locator('#ftot')).toContainText('218 cal');   // 2 × 84 g × 1.30
  });

  test('barcode lookup by number', async ({ page }) => {
    await page.locator('[data-fab]').click();
    await page.locator('#fcode').fill('0123456789012');
    await page.locator('[data-fform=code] button').click();
    await expect(page.locator('.fpick')).toContainText('Greek Yogurt · Fage');
    await expect(page.locator('#ftot')).toContainText('100 cal · 17.5 g protein');      // 1 × 170 g
    await page.locator('[data-fadd]').click();
    await expect(page.locator('.fe')).toContainText('Greek Yogurt');
    await page.locator('[data-fab]').click();
    await page.locator('#fcode').fill('11112222');
    await page.locator('[data-fform=code] button').click();
    await expect(page.locator('.fmsg')).toContainText("isn't in the food database");
  });

  test('quick add, macros and streak', async ({ page }) => {
    await quickAdd(page, 'Protein shake', 160, { p: 30 });
    await expect(page.locator('.fe')).toContainText('Protein shake');
    await expect(page.locator('.m3').nth(2)).toContainText('30 g');
    await expect(page.locator('.flame b')).toHaveText('1');
  });

  test('previous days via arrows and week strip', async ({ page }) => {
    await page.locator('[data-fday="-1"]').click();
    await expect(page.locator('.fttl h2')).not.toHaveText('Today');
    await quickAdd(page, 'Rice', 500);
    await page.locator('[data-fday="1"]').click();
    await expect(page.locator('.fttl h2')).toHaveText('Today');
    await expect(page.locator('.fe')).toHaveCount(0);
  });

  test('copy yesterday\'s meal', async ({ page }) => {
    await page.locator('[data-fday="-1"]').click();
    await quickAdd(page, 'Eggs', 210, { meal: 'Breakfast' });
    await page.locator('[data-fday="1"]').click();
    await page.locator('[data-fcopy="Breakfast"]').click();
    await expect(page.locator('.mcard').first().locator('.fe')).toContainText('Eggs');
    await expect(page.locator('.flame b')).toHaveText('2');
  });

  test('water cups', async ({ page }) => {
    await page.locator('[data-fopen=water]').click();
    await page.locator('[data-fwater="3"]').click();
    await expect(page.locator('.cup.on')).toHaveCount(3);
    await expect(page.locator('[data-fopen=water]')).toContainText('24 oz');
    await page.locator('[data-fwater="3"]').click();         // tap the last one again to undo it
    await expect(page.locator('.cup.on')).toHaveCount(2);
    await page.reload();
    await expect(page.locator('[data-fopen=water]')).toContainText('16 oz');
  });

  test('exercise row shows sets logged in the Workout tab', async ({ page }) => {
    await page.locator('.bnav [data-view="lift"]').click();
    await page.locator('#day [data-open]').first().click();
    await page.locator('#day .set .ck').first().click();
    await page.locator('.bnav [data-view="food"]').click();
    await expect(page.locator('.hrow[data-view=lift]')).toContainText('1 sets logged today');
  });

  test('weight and notes', async ({ page }) => {
    await page.locator('[data-fopen=weight]').click();
    await page.locator('#fw').fill('181.4');
    await page.locator('[data-fform=weight] button').click();
    await expect(page.locator('[data-fopen=weight]')).toContainText('181.4 lb today');
    await page.locator('[data-fopen=note]').click();
    await page.locator('#fnote').fill('Felt strong');
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.locator('#fnote')).toHaveValue('Felt strong');
  });

  test('Progress: last 7 days chart and weight history', async ({ page }) => {
    await quickAdd(page, '', 700);
    await page.locator('.bnav [data-view="progress"]').click();
    await expect(page.locator('.week .wb')).toHaveCount(7);
    await expect(page.locator('.week .wb.cur title')).toHaveText('700 cal');
    await expect(page.locator('#pview')).toContainText('Average 700 cal a day');
  });

  test('food goes into backups', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit handles file downloads differently');
    await quickAdd(page, 'Oats', 300);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#bkbtn').click()]);
    const data = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    expect(JSON.stringify(data.food.days)).toContain('Oats');
  });

  test('camera Scan button only in the new iPhone app, and its result is looked up', async ({ page }) => {
    await page.locator('[data-fab]').click();
    await expect(page.locator('[data-fscan]')).toHaveCount(0);
    await page.addInitScript(() => {
      window.liftCanScan = true;
      window.webkit = { messageHandlers: { lift: { postMessage: m => { if (m.type === 'scan') setTimeout(() => window.liftBarcode('0123456789012'), 0); } } } };
    });
    await page.reload();
    await page.locator('[data-fab]').click();
    await page.locator('[data-fscan]').click();
    await expect(page.locator('.fpick')).toContainText('Greek Yogurt');
  });

  test('Today screen fits an iPhone screen', async ({ page }) => {
    await search(page, 'chicken');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});

test.describe('exercises library', () => {
  test.beforeEach(async ({ page }) => { await page.locator('.bnav [data-view="lib"]').click(); });

  test('muscle-group cards with highlighted figures', async ({ page }) => {
    await expect(page.locator('.xhead h2')).toHaveText('Exercises');
    await expect(page.locator('.xcard b')).toHaveText(['Chest', 'Back', 'Legs', 'Glutes', 'Deltoids', 'Biceps', 'Triceps', 'Forearm', 'Abs', 'Stretching']);
    for (const c of await page.locator('.xcard').all()) await expect(c.locator('.mhl').first()).toBeAttached();
  });

  test('open a group, open an exercise, save it', async ({ page }) => {
    await page.locator('[data-xgroup="chest"]').click();
    await expect(page.locator('.xhead h2')).toHaveText('Chest');
    await expect(page.locator('.xrow', { hasText: 'Barbell Bench Press' })).toHaveCount(1);   // in both programs, listed once
    await page.locator('.xrow', { hasText: 'Barbell Bench Press' }).click();
    await expect(page.locator('.sheet')).toContainText('My plan · Push');
    await expect(page.locator('.sheet')).toContainText('Classic · Chest');
    await expect(page.locator('.sheet .video iframe')).toHaveCount(1);
    await page.locator('[data-xsave]').click();
    await expect(page.locator('[data-xsave]')).toHaveText('★ Saved');
    await page.locator('.shh [data-fsheetclose]').click();
    await page.locator('[data-xback]').click();
    await page.locator('[data-xsaved]').click();
    await expect(page.locator('.xrow')).toHaveCount(1);
    await page.reload();
    await page.locator('[data-xsaved]').click();
    await expect(page.locator('.xrow')).toContainText('Barbell Bench Press');
  });

  test('search and equipment filter', async ({ page }) => {
    await page.locator('#xq').fill('curl');
    await expect(page.locator('.xcard')).toHaveCount(0);
    const n = await page.locator('.xrow').count();
    expect(n).toBeGreaterThan(3);
    await page.locator('[data-xfilter]').click();
    await page.locator('[data-xequip="Dumbbell"]').click();
    for (const r of await page.locator('.xrow small').all()) await expect(r).toContainText('Dumbbell');
  });

  test('history from the Workout tab shows in the library', async ({ page }) => {
    await page.locator('.bnav [data-view="lift"]').click();
    await page.locator('#day [data-open]').first().click();
    const set1 = page.locator('#day .set').first();
    await set1.locator('[data-f=w]').fill('185');
    await set1.locator('[data-f=r]').fill('8');
    await set1.locator('.ck').click();
    await page.locator('.bnav [data-view="lib"]').click();
    await page.locator('#xq').fill('bench press');
    await page.locator('.xrow', { hasText: 'Barbell Bench Press' }).click();
    await expect(page.locator('.sheet .hist')).toContainText('185×8');
  });

  test('library fits an iPhone screen', async ({ page }) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('Stretching: 46 stretches with pictures, detail, done today', async ({ page }) => {
    await expect(page.locator('[data-xgroup="stretch"]')).toContainText('46 stretches');
    await page.locator('[data-xgroup="stretch"]').click();
    await expect(page.locator('.xhead h2')).toHaveText('Stretching');
    await expect(page.locator('.xrow.xs')).toHaveCount(46);
    await expect(page.locator('.xrow.xs').first()).toContainText('Abs and lumbar area muscle stretch');
    for (const th of await page.locator('.xrow.xs .thumb').all()) await expect(th.locator('.mhl').first()).toBeAttached();
    await page.locator('.xrow', { hasText: 'Pigeon stretch' }).click();
    await expect(page.locator('.sheet')).toContainText('Hold 45 s · each side');
    await expect(page.locator('.sheet .chip.p')).toHaveText(['Glutes']);
    await page.locator('[data-xdone]').click();
    await expect(page.locator('[data-xdone]')).toHaveText('✓ Done today');
    await page.locator('.shh [data-fsheetclose]').click();
    await expect(page.locator('.xrow', { hasText: 'Pigeon stretch' })).toContainText('Done today');
  });

  test('stretch filter and search', async ({ page }) => {
    await page.locator('[data-xfilter]').click();
    await page.locator('[data-xequip="Stretch"]').click();
    await expect(page.locator('.xrow')).toHaveCount(46);
    await page.locator('[data-xequip=""]').click();
    await page.locator('#xq').fill('neck');
    await expect(page.locator('.xrow')).toHaveCount(2);
  });
});
