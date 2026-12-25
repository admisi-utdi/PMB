const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.resolve(root, '..', 'PALET-TEMA-UTDI.md'), 'utf8');
const target = path.resolve(root, 'styles', 'themes.css');
const previous = fs.readFileSync(target, 'utf8');
const ids = ['utdi', 'hut-ri', 'ramadan', 'dies-natalis', 'akhir-tahun', 'nordic-blue'];
const dark = previous.match(/\[data-theme="utdi"\]\[data-mode="dark"\]\s*\{[\s\S]*?\n\}/)?.[0];
if (!dark) throw new Error('UTDI dark mode block is missing.');

function palette(id) {
  const blocks = [...source.matchAll(/```css\s*([\s\S]*?)```/g)];
  const block = blocks.map((match) => match[1]).find((css) => css.includes(`[data-theme="${id}"]`));
  if (!block) throw new Error(`Palette ${id} not found.`);
  const body = block.slice(block.indexOf('{') + 1, block.lastIndexOf('}')).trim();
  const accent = body.match(/--color-accent:\s*(#[0-9a-fA-F]{6})/);
  if (!accent) throw new Error(`Accent ${id} not found.`);
  const additions = [
    !body.includes('--color-accent-light:') ? `  --color-accent-light: ${accent[1]};` : null,
    '  --color-success: #117443;',
    '  --color-warning: #A24808;',
    '  --color-danger: #B3261E;',
    '  --button-whatsapp-bg: #25D366;',
    '  --button-whatsapp-fg: #1B1F3B;',
    '  --shadow-sm: 0 1px 2px rgb(27 31 59 / 0.06);',
    '  --shadow-md: 0 4px 12px rgb(27 31 59 / 0.08);',
  ].filter(Boolean);
  return `${body}\n${additions.join('\n')}`;
}

const css = [
  '/* Palette source: ../PALET-TEMA-UTDI.md. Run node scripts/build-theme-palette.cjs after palette edits. */',
  `:root {\n${palette('utdi')}\n}`,
  'html { transition: background-color 300ms ease, color 300ms ease; }',
  ...ids.map((id) => `[data-theme="${id}"] {\n${palette(id)}\n}`),
  dark.replace('  --color-accent-strong: #F08519;', '  --color-accent-strong: #F08519;\n  --color-accent-light: #F08519;'),
  '',
].join('\n\n');
fs.writeFileSync(target, css);
console.log(`Updated ${path.relative(root, target)} from six palettes.`);
