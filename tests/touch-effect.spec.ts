import { test, expect, Page, CDPSession } from '@playwright/test';

// 0/1 effect (canvas.touch-fx, a fixed canvas at the end of body). Wanted: faint green digits only where a finger
// taps or the mouse clicks, staying in place and fading out. Not wanted: a "rain" or trail of digits while
// dragging or scrolling (bugs seen on production after PR #7), and any effect on hover or the mouse wheel.

type Point = { x: number; y: number };

// Painted canvas pixels, split into those near the finger path and those far from it.
async function painted(page: Page, path: Point[] = [], radius = 0) {
  return page.evaluate(
    ({ path, radius }) => {
      const c = document.querySelector<HTMLCanvasElement>('canvas.touch-fx, body > canvas');
      if (!c) return { exists: false, near: 0, far: 0 };
      const k = c.width / innerWidth;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let near = 0, far = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] === 0) continue;
          const isNear = path.some((p) => Math.hypot(x / k - p.x, y / k - p.y) <= radius);
          if (isNear) near++; else far++;
        }
      }
      return { exists: true, near, far };
    },
    { path, radius },
  );
}

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', p?: Point) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
}

test.describe('@regression Philosophy of Testing - Tap and click 0/1 effect', () => {
  test('mouse hover and wheel never draw the effect', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    for (let i = 0; i < 20; i++) await page.mouse.move(300 + i * 30, 300 + i * 10);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(300);
    const p = await painted(page);
    expect(p.near + p.far, 'pixels drawn for hover or wheel').toBe(0);
  });

  test('a mouse click draws digits only where it clicked, then they fade out', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => scrollTo(0, 2000));
    const at = { x: 640, y: 500 };
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    // dragging after the click must not drag the digits along
    for (let i = 1; i <= 10; i++) await page.mouse.move(at.x, at.y - i * 25);
    await page.mouse.up();
    await page.waitForTimeout(150);
    const during = await painted(page, [at], 64 + 16);
    expect(during.near, 'digits at the click').toBeGreaterThan(200);
    expect(during.far, 'pixels drawn away from the click').toBe(0);
    await page.waitForTimeout(4000);
    const after = await painted(page);
    expect(after.near + after.far, 'canvas cleared after the click').toBe(0);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('digits appear only where the finger touched, stay there and fade out', async ({ page }) => {
      await page.goto('/', { waitUntil: 'load' });
      await page.evaluate(() => scrollTo(0, 2000));
      const cdp = await page.context().newCDPSession(page);

      const at = { x: 200, y: 600 };
      await touch(cdp, 'touchStart', at);
      // the finger then slides up as in a scroll: no trail must follow it
      for (let i = 1; i <= 12; i++) {
        await touch(cdp, 'touchMove', { x: 200, y: 600 - i * 15 });
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(120);

      // Cluster reach (3 cells of 15 px) plus a margin
      const during = await painted(page, [at], 64 + 16);
      expect(during.exists, 'effect canvas exists').toBe(true);
      expect(during.near, 'digits where the finger touched').toBeGreaterThan(200);
      expect(during.far, 'pixels drawn away from the touch point').toBe(0);

      await touch(cdp, 'touchEnd');
      await page.waitForTimeout(4000);
      const after = await painted(page);
      expect(after.near + after.far, 'canvas cleared after the finger lifts').toBe(0);
    });

    test('scrolling without a finger on the screen draws no rain of digits', async ({ page }) => {
      await page.goto('/', { waitUntil: 'load' });
      const cdp = await page.context().newCDPSession(page);
      // A short tap, then the page keeps moving (as with momentum scrolling after a flick)
      await touch(cdp, 'touchStart', { x: 120, y: 700 });
      await touch(cdp, 'touchEnd');
      let far = 0;
      for (let i = 1; i <= 15; i++) {
        await page.evaluate((y) => scrollTo(0, y), i * 120);
        await page.waitForTimeout(16);
        far = Math.max(far, (await painted(page, [{ x: 120, y: 700 }], 64 + 16)).far);
      }
      expect(far, 'pixels drawn away from where the finger touched, while scrolling').toBe(0);
    });
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('there is no effect', async ({ page }) => {
      await page.goto('/', { waitUntil: 'load' });
      expect((await painted(page)).exists, 'effect canvas with reduced motion').toBe(false);
    });
  });
});
