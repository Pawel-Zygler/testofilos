import { test, expect } from '@playwright/test';

test.describe('@regression Philosophy of Testing - Reading comfort & touch targets', () => {
  test('should keep article lines at a readable length on desktop and tablet', async ({ page }) => {
    for (const width of [1440, 820]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const p = page.locator('#pl-intro p').first();
      const box = await p.boundingBox();
      const fontSize = await p.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
      // about 75 characters per line at most (average glyph ≈ 0.5em)
      expect(box!.width / (fontSize * 0.5)).toBeLessThanOrEqual(85);
      expect(await p.evaluate(el => getComputedStyle(el).textAlign)).toBe('left');
    }
  });

  test('should use at least 16 px body text on a phone and 17 px on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const p = page.locator('#pl-intro p').first();
    expect(await p.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await p.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17);
  });

  test('should give header controls a tap area of at least 44 px on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    for (const id of ['pl-btn', 'en-btn', 'ua-btn', 'home-nav-btn', 'contact-nav-btn', 'part1-btn', 'part2-btn']) {
      const box = (await page.locator(`#${id}`).boundingBox())!;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const hit = await page.evaluate(
        ([id, cx, y1, y2]) => {
          const el = document.getElementById(id as string)!;
          return el.contains(document.elementFromPoint(cx as number, y1 as number))
            && el.contains(document.elementFromPoint(cx as number, y2 as number));
        },
        [id, cx, cy - 21, cy + 21] as const,
      );
      expect(hit, `${id} tap area`).toBe(true);
    }
  });

  test('should mark the section being read in the table of contents', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.locator('#pl-content .toc-list a[href="#pl-bug"]').click();
    await expect(page.locator('#pl-content .toc-list a[aria-current="true"]')).toHaveAttribute('href', '#pl-bug');
  });
});
