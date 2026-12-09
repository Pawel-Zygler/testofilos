import { test, expect } from '@playwright/test';
import { TestofilosPage } from '../pages/TestofilosPage';

// Visual regression for the "true ≠ false" logo: on the landing page and as the icon in the
// browser tab. Both are pure vector shapes (the logo's text is converted to outlines), so the
// snapshots do not depend on the fonts installed on the machine.
test.describe('@regression @visual Philosophy of Testing - Logo & Browser Tab Icon', () => {
  let testofilos: TestofilosPage;

  test.beforeEach(async ({ page }) => {
    testofilos = new TestofilosPage(page);
  });

  // Since the landing redesign the page title sits once, on the landing; the sticky runner bar
  // shows the logo next to a command line instead of repeating the title.
  for (const vp of [
    { name: 'desktop', width: 1280, height: 800, shot: 'logo-landing-desktop.png' },
    { name: 'phone', width: 390, height: 844, shot: 'logo-landing-mobile.png' },
  ]) {
    test(`should show the logo in the runner bar next to the command line (${vp.name})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await testofilos.goto();
      const logo = testofilos.siteLogo;
      await logo.scrollIntoViewIfNeeded();
      await expect(logo).toBeVisible();
      await expect(logo).toHaveAttribute('src', 'logo.svg');
      // Decorative: the H1 on the landing already names the site
      await expect(logo).toHaveAttribute('alt', '');
      expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), 'logo.svg loaded').toBe(true);

      const logoBox = (await logo.boundingBox())!;
      const cmdBox = (await page.locator('.runner-cmd').boundingBox())!;
      expect(Math.round(logoBox.width)).toBe(40);
      expect(Math.round(logoBox.height)).toBe(40);
      // Left of the command line and on the same row
      expect(logoBox.x + logoBox.width).toBeLessThan(cmdBox.x);
      const logoMiddle = logoBox.y + logoBox.height / 2;
      expect(logoMiddle).toBeGreaterThan(cmdBox.y);
      expect(logoMiddle).toBeLessThan(cmdBox.y + cmdBox.height);

      await expect(logo).toHaveScreenshot(vp.shot, { maxDiffPixelRatio: 0.02 });
    });
  }

  test('should use the ≠ icon from the logo in the browser tab', async ({ page, request }) => {
    await testofilos.goto();
    await expect(testofilos.favicon).toHaveAttribute('href', 'favicon.svg');
    await expect(testofilos.favicon).toHaveAttribute('type', 'image/svg+xml');

    const response = await request.get('/favicon.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');

    // A headless browser draws no tab strip, so render the icon at the sizes a tab uses:
    // 16 px on standard displays and 32 px on high-density ones.
    for (const size of [16, 32]) {
      await page.setViewportSize({ width: size, height: size });
      await page.goto('/favicon.svg');
      await expect(page).toHaveScreenshot(`favicon-tab-${size}px.png`, { maxDiffPixelRatio: 0.02 });
    }
  });
});
