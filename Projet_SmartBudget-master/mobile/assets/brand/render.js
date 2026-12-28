const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const { mark, NAVY } = require('./mark');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });

const svg = (body, bg = null) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>`;
const scaled = (body, s) => `<g transform="translate(${512 - 512 * s} ${512 - 512 * s}) scale(${s})">${body}</g>`;
const png = (name, s, width) =>
  fs.writeFileSync(`${out}/${name}`, new Resvg(s, { fitTo: { mode: 'width', value: width }, background: 'rgba(0,0,0,0)' }).render().asPng());

const KEY = '#FF00FF'; // magenta = "make transparent" (post-processed)
// iOS / store icon: full-bleed navy (iOS rounds the corners itself)
png('icon.png', svg(scaled(mark(), 0.92), NAVY), 1024);
png('favicon.png', svg(scaled(mark(), 0.92), NAVY), 48);
// Android adaptive icon: mark must fit the 66 % safe zone
png('android-icon-background.png', svg('', NAVY), 512);
png('android-icon-foreground.png', svg(scaled(mark(), 0.62)), 512);
png('android-icon-monochrome.png', svg(scaled(mark({ colors: { green: '#fff', greenDark: '#fff', yellow: '#fff', bars: '#000', cutout: '#000' } }), 0.62), '#000'), 432);
// Splash: mark on transparent, shown on the navy splash background
png('splash-icon.png', svg(mark()), 512);
// Source files
fs.writeFileSync(`${out}/logo.svg`, svg(scaled(mark(), 0.92), NAVY));
fs.writeFileSync(`${out}/logo-mark.svg`, svg(mark({ cutout: 'none' })));
