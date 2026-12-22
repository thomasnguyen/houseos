// "Lights on": the house at night, lit only by its own lamps, screens and a little moon.
import * as THREE from 'three';

const WARM = '#ffb056', PINK = '#ff3f86', ORANGE = '#ff8a2a';
function art(kind) { // what the screens show: drawn here, nothing downloaded
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 144; const x = cv.getContext('2d');
  if (kind === 'screen') { // a film frame: dusk over hills
    const g = x.createLinearGradient(0, 0, 0, 144); g.addColorStop(0, '#2a1b5e'); g.addColorStop(.55, '#ff5a7a'); g.addColorStop(.8, '#ffb35a'); x.fillStyle = g; x.fillRect(0, 0, 256, 144);
    x.fillStyle = '#fff1c9'; x.beginPath(); x.arc(170, 96, 20, 0, 7); x.fill();
    x.fillStyle = '#3a1d4f'; x.beginPath(); x.moveTo(0, 144); x.lineTo(0, 104); x.quadraticCurveTo(60, 78, 120, 108); x.quadraticCurveTo(190, 132, 256, 96); x.lineTo(256, 144); x.fill();
    x.fillStyle = '#1e1030'; x.beginPath(); x.moveTo(0, 144); x.lineTo(0, 124); x.quadraticCurveTo(90, 104, 160, 128); x.quadraticCurveTo(210, 140, 256, 122); x.lineTo(256, 144); x.fill();
  } else { // laptop: a warm document
    x.fillStyle = '#ff9a3d'; x.fillRect(0, 0, 256, 144); x.fillStyle = '#fff3df'; x.fillRect(18, 16, 150, 112); x.fillStyle = '#ffd29a'; for (let k = 0; k < 6; k++) x.fillRect(30, 30 + k * 15, 60 + (k * 37) % 70, 6); x.fillStyle = '#7a3b12'; x.fillRect(182, 16, 56, 50);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const theme = {
  name: 'Lights on',
  bg: ['#0c0e17', '#08090e'],
  ground: { color: '#5a5048', radius: 30, hold: .16 },
  plinth: { margin: 1.25, h: .18, color: '#a8998c', r: .05 },
  cutH: 1.1, nearH: .5, wallT: .16, slabT: .3, gap: 5.2, gapMany: 3.4, doors: true, strings: { color: '#efe4d0', opacity: .22 },
  colors: { cap: '#efe4d0', exterior: '#343957', slab: '#2c304a', glass: '#0d1326', frame: '#efe4d0', door: '#e6d8c0' },
  glassOpacity: .62,
  roomStyle: (r) => ({ floorTint: { tile: '#dfe6e2', oak: '#c58a55' }[r.floor] }),
  // What the house already has is drawn with the nearest model in these colours: `color` is the model's main part, `also` names other parts.
  restyle: (i, r) => {
    if (i.type === 'sofa') return { color: '#3d4257' };
    if (i.type === 'armchair') return { color: '#c9834f' };
    if (i.type === 'bed') return /kid/i.test(r.name) ? { color: '#f0e9dc', also: { duvet: i.x < 2 ? '#f0b64c' : '#ef7f66', throw: '#3f6f9a' } } : { color: '#8a5f3f', also: { duvet: '#5b5f95', throw: '#c98f7a' } };
    if (i.type === 'sideboard' || i.type === 'shelf') return { color: '#8a5f3f' };
    if (i.type === 'coffee table' || i.type === 'dining table' || (i.type === 'nightstand' && !/^#f/.test(i.color))) return { color: '#b07a4e' };
    if (i.type === 'chair') return { color: '#2f3342' };
  },
  // room dots in the list: the room's real light colour
  dots: { 'Living room': '#ff4f8b', 'Powder room': '#ffc890', 'Study': '#ff8a2a', "Kids' room": '#4f9bff', 'Upstairs bathroom': '#d6e8ff' }, dot: '#ffb456',
  glows: { display: ['#bfe0ff', .35], oven: [ORANGE, .5], fire: [ORANGE, 1], candle: [WARM, .8] }, // parts of a fixture that shine and light nothing
  // light: a dim moon as the one sun, deep blue sky, and every lamp and screen as a real source
  sun: { az: 248, el: 40, color: '#9db8ff', intensity: .7, soft: 3 },
  sky: { color: '#4560c4', ground: '#3a3340', intensity: .5, live: .34, bounce: .1, side: { color: '#6f86d8', intensity: .26, el: 12 }, out: { color: '#9aa3c0', intensity: .14 } },
  practicals: { color: WARM, shade: '#ffc070', glow: 1.9, intensity: 9, spot: 22, cone: 76, distance: 7.5, fill: .3 },
  screens: { color: '#ff7a6a', laptop: ORANGE, glow: 1.7, intensity: 2.6, spot: 7, cone: 62, distance: 6, fill: .35, back: { color: PINK, intensity: 7, distance: 5 } },
  screenArt: art, lampShadows: true,
  toneMapping: THREE.AgXToneMapping, exposure: 1.45, samples: 96, perFrame: 3, shadowMap: 2048,
  rough: { matte: .88, gloss: .3, wall: .95, floor: .55 },
  camera: { fov: 24, house: { az: 222, el: 31, pad: [.05, .05], padPhone: [.03, .04] }, floor: { az: 222, el: 44, pad: [.05, .06], padPhone: [.03, .05] }, room: { az: 214, el: 38, elSmall: 55, pad: [.05, .06], padPhone: [.03, .05] } },
  post: { vignette: .3, bloom: 1.1, bloomThr: .9, grain: .035 },
  // the light under one piece (docs/design/05-arrange.md): cream when it is yours to move, amber while it is new, night with a red rim where it can't go
  // `no` is the light that comes out as --no (#ff6b5e) on screen: put in as it is, the tone curve turns it pale pink
  piece: { light: '#f4ead9', amber: '#ffb456', no: [1.2, -.05, -.03], gain: .9, amberGain: 1.35, locked: .45, flash: 1.5, rim: .055, lift: .08, drop: .35 },
  roomTagY: 1.5, focusDim: .08, focusNight: .6, smallRoom: 10, liftAbove: 11, settleFade: 280, motion: { travel: 900, walls: 250 },
};
