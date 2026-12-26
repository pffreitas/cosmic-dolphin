import { colors } from '@/constants/theme';

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map(part => parseInt(part, 16) / 255);
  const [r, g, b] = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

it.each(['light', 'dark'] as const)('%s Home text, selected topics, boundaries and focus are readable on black', mode => {
  const c = colors[mode];
  for (const ground of [c.homeHeaderBg, c.homeHeaderPressed]) {
    expect(ratio(c.homeHeaderFg, ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.homeHeaderFocus, ground)).toBeGreaterThanOrEqual(3);
    expect(ratio(c.homeHeaderBorder, ground)).toBeGreaterThanOrEqual(3);
  }
  expect(ratio(c.homeHeaderBg, c.homeHeaderFg)).toBeGreaterThanOrEqual(4.5);
});

it.each(['light', 'dark'] as const)('%s plum text, focus and meaningful UI retain Signal contrast', mode => {
  const c = colors[mode];
  expect([c.accent, c.accentFill, c.accentHover, c.accentFg, c.accentSoft, c.accentBorder]).toEqual(mode === 'light'
    ? ['#702562', '#702562', '#863976', '#FEF8FC', '#F4E6F0', '#DAB8D1']
    : ['#DFB0D2', '#A15290', '#8F427F', '#FEF8FC', '#372532', '#68465F']);
  expect(c.focus).toBe(c.accent);
  for (const ground of [c.bg, c.bgSubtle, c.bgPanel, c.bgInset]) {
    for (const text of [c.fg, c.fgSecondary, c.fgTertiary, c.accent, c.danger, c.success, c.warning]) expect(ratio(text, ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.focus, ground)).toBeGreaterThanOrEqual(3);
    expect(ratio(c.accentFill, ground)).toBeGreaterThanOrEqual(3);
  }
  for (const ground of [c.accentFill, c.accentHover]) expect(ratio(c.accentFg, ground)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(c.accent, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
  // borderStrong/accentBorder reinforce labelled controls, not their identity;
  // canonical audit.md records the non-contrast-bearing border exception.
});
