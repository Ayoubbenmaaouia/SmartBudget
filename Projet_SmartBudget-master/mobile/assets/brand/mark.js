// SmartBudget mark: wallet + rising bars + growth arrow, on a 1024 grid (optically centered).
const NAVY = '#1E2A4A', GREEN = '#3FC99A', GREEN_DARK = '#2FA97F', YELLOW = '#FFC83D';
function mark({ cutout = NAVY, colors = {} } = {}) {
  const g = colors.green ?? GREEN, gd = colors.greenDark ?? GREEN_DARK, y = colors.yellow ?? YELLOW;
  const bars = colors.bars ?? NAVY, hole = colors.cutout ?? cutout;
  return `
  <defs><clipPath id="wallet"><rect x="200" y="372" width="624" height="440" rx="92"/></clipPath></defs>
  <g transform="translate(0 40)">
    <path d="M 290 330 L 420 232 L 520 292 L 690 152" fill="none" stroke="${y}" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 610 140 L 716 130 L 706 236 Z" fill="${y}" stroke="${y}" stroke-width="20" stroke-linejoin="round"/>
    <g clip-path="url(#wallet)">
      <rect x="200" y="372" width="624" height="440" fill="${g}"/>
      <rect x="200" y="372" width="624" height="64" fill="${gd}"/>
    </g>
    <rect x="640" y="532" width="212" height="148" rx="74" fill="${hole}"/>
    <circle cx="716" cy="606" r="32" fill="${y}"/>
    ${[[282, 92], [366, 150], [450, 208]].map(([x, h]) => `<rect x="${x}" y="${742 - h}" width="60" height="${h}" rx="20" fill="${bars}"/>`).join('\n    ')}
  </g>`;
}
module.exports = { mark, NAVY, GREEN, GREEN_DARK, YELLOW };
