/*
 * Draws the brand book's pictures of the mark (docs/brand.md, section 5) from
 * the mark itself (public/favicon.svg) and the tokens (src/web/ui/tokens.css),
 * so that they can be drawn again when either changes:
 *
 *   node docs/brand/build.mjs
 *
 * It writes, beside this file:
 *   mark-black.svg       the mark in black, for a light ground
 *   mark-white.svg       the mark in white, for a dark ground
 *   black-and-white.png  both, each on its ground
 *   with-name.png        the mark beside the name, as in the app's top bar
 *
 * The mark at its sizes needs no picture: the book shows public/favicon.svg
 * itself at each width.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const root = (name) => fileURLToPath(new URL(`../../${name}`, import.meta.url));

const mark = readFileSync(root('public/favicon.svg'), 'utf8');
const tokens = readFileSync(root('src/web/ui/tokens.css'), 'utf8');
const font = readFileSync(
  root('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'),
).toString('base64');

function token(name) {
  const found = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!found) throw new Error(`tokens.css has no --${name}`);
  return found[1].trim();
}

// The mark is drawn in two colours: the first shape is its ground, and the
// other colour is the toque. The heart is cut in the ground's colour.
const fills = [...new Set([...mark.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]))];
if (fills.length !== 2) throw new Error(`the mark should have two colours, found ${fills.length}`);
const [ground, toque] = fills;
const inColours = (groundColour, toqueColour) =>
  mark.replaceAll(`fill="${ground}"`, 'fill="GROUND"').replaceAll(`fill="${toque}"`, `fill="${toqueColour}"`).replaceAll('fill="GROUND"', `fill="${groundColour}"`);

const black = inColours('#000000', '#ffffff');
const white = inColours('#ffffff', '#000000');
writeFileSync(here('mark-black.svg'), black);
writeFileSync(here('mark-white.svg'), white);

const sized = (svg, px) => svg.replace('<svg ', `<svg width="${px}" height="${px}" `);

const page = (body) => `<!doctype html>
<meta charset="utf-8" />
<style>
  @font-face {
    font-family: 'Manrope';
    font-weight: 200 800;
    src: url(data:font/woff2;base64,${font}) format('woff2');
  }
  html, body { margin: 0; }
  body { display: inline-block; }
  svg { display: block; flex: none; }
  .pair { display: flex; }
  .panel { padding: 40px 56px; }
  /* The top bar's brand, as src/web/app/app.css sets it, at twice its size. */
  .lockup {
    display: inline-flex;
    align-items: center;
    gap: 16px;
    padding: 40px 48px;
    background: ${token('paper')};
    color: ${token('ink')};
    font-family: 'Manrope';
    font-size: 48px;
    font-weight: 700;
    letter-spacing: -0.035em;
    white-space: nowrap;
  }
</style>
${body}`;

const pictures = {
  'black-and-white.png': `<div class="pair">
    <div class="panel" style="background:#ffffff">${sized(black, 96)}</div>
    <div class="panel" style="background:#000000">${sized(white, 96)}</div>
  </div>`,
  'with-name.png': `<div class="lockup">${sized(mark, 56)}Crowd Pleasers</div>`,
};

const browser = await chromium.launch();
const tab = await browser.newPage({ deviceScaleFactor: 2 });
for (const [name, body] of Object.entries(pictures)) {
  await tab.setContent(page(body));
  await tab.evaluate(() => document.fonts.ready);
  await tab.locator('body > *').first().screenshot({ path: here(name) });
}
await browser.close();
