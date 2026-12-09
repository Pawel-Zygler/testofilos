import { test, expect, Page } from '@playwright/test';

// Landing "true ≠ false" (decorative intro above the header). Bug seen on production after PR #7:
// on a phone held sideways (short viewport, about 844 × 300 CSS px in Brave on iPhone) the title
// grew up into the logo and the language switch, the ≠ sat on the title and the word "false"
// ran under the title and the subtitle. The elements of the landing must never overlap,
// whatever the screen size.

type Box = { x: number; y: number; width: number; height: number };

const VIEWPORTS = [
  { name: 'phone landscape (bug report)', width: 844, height: 300 },
  { name: 'phone landscape, large', width: 932, height: 340 },
  { name: 'phone portrait', width: 390, height: 844 },
  { name: 'small phone', width: 360, height: 640 },
  { name: 'tablet portrait', width: 768, height: 1024 },
  { name: 'laptop, short', width: 1280, height: 720 },
  { name: 'desktop', width: 1920, height: 1080 },
];

// Tight boxes: the ≠ uses its path (the drawn strokes), the texts the extent of their glyph lines.
const ELEMENTS = {
  bar: '.ih-bar',
  neq: '.ih-neq path',
  trueWord: '.ih-true',
  falseWord: '.ih-false',
  title: '#main-title',
  lead: '#main-subtitle',
};

async function boxes(page: Page): Promise<Record<keyof typeof ELEMENTS, Box>> {
  return page.evaluate((sel) => {
    const out: Record<string, Box> = {};
    for (const [key, s] of Object.entries(sel)) {
      const el = document.querySelector(s);
      if (!el) throw new Error(`Missing landing element ${s}`);
      // Bar: only its visible content (brand + nav), not the full-width strip
      const r =
        key === 'bar'
          ? Array.from(el.children).map((c) => c.getBoundingClientRect()).reduce((a, b) => {
              const x = Math.min(a.left, b.left), y = Math.min(a.top, b.top);
              return new DOMRect(x, y, Math.max(a.right, b.right) - x, Math.max(a.bottom, b.bottom) - y);
            })
          : el instanceof SVGElement
            ? el.getBoundingClientRect()
            : (() => {
                // Text: the ink of its glyphs, line by line (not the full-width block,
                // and not the empty space above and below the letters)
                const cs = getComputedStyle(el);
                const ctx = document.createElement('canvas').getContext('2d')!;
                ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
                const m = ctx.measureText(el.textContent || '');
                const range = document.createRange();
                range.selectNodeContents(el);
                const lines = Array.from(range.getClientRects()).filter((r) => r.width > 0);
                let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                for (const r of lines) {
                  const baseline = r.top + m.fontBoundingBoxAscent;
                  x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right);
                  y0 = Math.min(y0, baseline - m.actualBoundingBoxAscent);
                  y1 = Math.max(y1, baseline + m.actualBoundingBoxDescent);
                }
                return new DOMRect(x0, y0, x1 - x0, y1 - y0);
              })();
      out[key] = { x: r.x, y: r.y, width: r.width, height: r.height };
    }
    return out;
  }, ELEMENTS) as Promise<Record<keyof typeof ELEMENTS, Box>>;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? Math.round(w * h) : 0;
}

// Pairs that must not touch. "true" may sit behind the title only as a faint background word,
// so it is checked against the bar and the ≠, not against the text.
const MUST_NOT_OVERLAP: [keyof typeof ELEMENTS, keyof typeof ELEMENTS][] = [
  ['bar', 'title'],
  ['bar', 'lead'],
  ['bar', 'neq'],
  ['neq', 'title'],
  ['neq', 'lead'],
  ['neq', 'falseWord'],
  ['falseWord', 'title'],
  ['falseWord', 'lead'],
];

test.describe('@regression @visual Philosophy of Testing - Landing true ≠ false layout', () => {
  for (const vp of VIEWPORTS) {
    test(`landing elements do not overlap: ${vp.name} ${vp.width}×${vp.height}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/', { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('#main-title')).toBeVisible();

      const b = await boxes(page);
      const overlaps = MUST_NOT_OVERLAP
        .map(([p, q]) => ({ pair: `${p} × ${q}`, px: overlapArea(b[p], b[q]) }))
        .filter((o) => o.px > 0);
      expect(overlaps, `Overlapping landing elements at ${vp.width}×${vp.height}`).toEqual([]);

      // Title and subtitle fully on the first screen
      for (const key of ['title', 'lead'] as const) {
        expect(b[key].y, `${key} starts below the top edge`).toBeGreaterThanOrEqual(0);
        expect(b[key].y + b[key].height, `${key} ends above the bottom edge`).toBeLessThanOrEqual(vp.height);
      }
    });
  }

  test('the page title is shown once, on the landing (no repeats in the bar or the tabs)', async ({ page }) => {
    for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      await page.goto('/', { waitUntil: 'load' });
      const shown = await page.evaluate(() => {
        const title = document.getElementById('main-title')!.textContent!.trim().toLowerCase();
        // Visible elements that show the title as a heading or label (prose that mentions
        // "filozofia testowania" and the footer copyright do not count)
        return Array.from(document.querySelectorAll('body *')).filter((el) => {
          if (el.closest('footer, script, style')) return false;
          const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').toLowerCase();
          const text = own.replace(/\s+/g, ' ').trim();
          if (text !== title && !text.startsWith(title + ' ·')) return false;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
        }).map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.className ? '.' + el.className : ''));
      });
      expect(shown, `elements showing the title at ${vp.width}×${vp.height}`).toEqual(['h1#main-title']);
    }
  });
});
