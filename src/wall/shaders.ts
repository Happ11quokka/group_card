// All colours are plain sRGB numbers from texture to screen (no colour space conversion anywhere),
// so that averages on screen can be compared directly with the painting.
import { MARGIN } from '../pieces';

const LAMP = /* glsl */`
// Light of a topic: how much of it has come to a sheet at \`at\`, 0..1. uLamp = where it starts, how far it has come, how strong.
uniform vec4 uLamp;
float lamp(vec2 at) { return uLamp.w * (1. - smoothstep(uLamp.z - 3., uLamp.z, distance(at, uLamp.xy))); }
`;
/** what is left of everything that is not lit */
const DARK = '.27';

/** Paper: one instanced quad per sheet, drawn back to front. The quad is larger than the paper; the rest holds its shadow. */
export const paperVertex = /* glsl */`
attribute vec4 iPlace;    // x, y, w, h of the paper
attribute vec4 iForm;     // turn, curl, kind of paper, seed
attribute vec4 iTint;     // own colour, 1 = written on in white
attribute vec4 iInk;      // place of the writing in the ink texture
attribute vec4 iInkBox;   // centre and half size of the writing, in units
attribute vec4 iPin;      // kind (-1 none), x, y, turn
#ifndef OWN
attribute vec4 iStick;    // a sticker: centre, size, cell of the sticker texture (-1 none) + turn (0..1 = whole circle)
varying vec4 vStick;
#endif

varying vec2 vCell; varying vec2 vLocal; varying vec2 vWorld;
varying vec4 vForm; varying vec4 vTint; varying vec4 vInk; varying vec4 vInkBox; varying vec4 vPin; varying vec2 vSize;

uniform vec4 uKnock;      // where a pin has just gone in, seconds since then, strength
${LAMP}
varying float vLamp;

void main() {
  vec2 p = position.xy; vLamp = lamp(iPlace.xy);
#ifdef OWN
  p *= 1.6;                                                  // room for the wide shadow of a paper in the hand
#endif
  vCell = p + .5;                                            // 0..1 over the atlas cell, paper fills .1 to .9
  vLocal = p * iPlace.zw / .8;
  // the knock runs through the papers around it
  float away = distance(iPlace.xy, uKnock.xy), late = uKnock.z - away * .06;
  float shake = late > 0. ? uKnock.w * exp(-away * .75 - late * 9.) * sin(late * 42.) : 0.;
#ifdef LIT
  shake += vLamp * .75;                                      // comes a little forward
#endif
  float c = cos(iForm.x + shake * .035), s = sin(iForm.x + shake * .035);
  vWorld = iPlace.xy + mat2(c, s, -s, c) * vLocal * (1. + shake * .06);
#ifndef OWN
  vStick = iStick;
#endif
  vForm = iForm; vTint = iTint; vInk = iInk; vInkBox = iInkBox; vPin = iPin; vSize = iPlace.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vWorld, 0., 1.);
}`;

export const paperFragment = /* glsl */`
#define MARGIN ${MARGIN.toFixed(3)}
uniform sampler2D uSheets, uInk, uPins, uPainting;
uniform float uFar;                                          // 0 reading distance .. 1 whole picture
uniform vec2 uPanel;
uniform vec4 uCrop;                                          // the part of uPainting that belongs to this panel: corner, size
uniform sampler2D uMotion;                                   // the same painting as a video, and how much of it shows
uniform vec4 uMotionCrop; uniform float uAlive;
uniform vec2 uLight;                                         // light at the left and right edge of a folded panel
#ifdef OWN                                                   // the visitor's own paper, drawn one by one
uniform sampler2D uFace;                                     // pieces, words and seal; larger than the paper by MARGIN
uniform float uLit;                                          // 1 = stays light while a topic is lit
uniform float uLift, uPinIn, uSoak, uFade;                   // 1 = in the hand, 1 = pin is in, 1 = part of the picture, 1 = there
#else
#ifdef LIT
const float uLift = .3, uLit = 1.;
#else
const float uLift = 0., uLit = 0.;
#endif
const float uPinIn = 1., uSoak = 1.;
uniform sampler2D uStickers;                                 // 6 x 4 cells
varying vec4 vStick;
#endif

varying vec2 vCell; varying vec2 vLocal; varying vec2 vWorld;
varying vec4 vForm; varying vec4 vTint; varying vec4 vInk; varying vec4 vInkBox; varying vec4 vPin; varying vec2 vSize; varying float vLamp;

vec4 paper(vec2 cell, float blur) {
  float k = floor(vForm.z + .5); vec2 at = vec2(mod(k, 4.), 1. - floor(k / 4.));
  return texture2D(uSheets, (at + clamp(cell, .012, .988)) / vec2(4., 2.), blur);
}
vec4 prop(float k, vec2 p, float blur) {
  vec2 inside = step(abs(p), vec2(.5));
  return texture2D(uPins, vec2((k + clamp(p.x + .5, .01, .99)) / 4., clamp(p.y + .5, .01, .99)), blur) * inside.x * inside.y;
}
vec3 picture(sampler2D from, vec4 crop, vec2 at, vec2 step_, float soak) {
  vec2 texel = step_ * crop.zw * vec2(textureSize(from, 0));
  return textureLod(from, crop.xy + clamp(at, .002, .998) * crop.zw, max(soak, log2(max(max(texel.x, texel.y), 1.)))).rgb;
}
vec2 turn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }

#ifdef OWN
vec4 onFace(vec2 local, float blur) {
  vec2 on = local / (vSize + 2. * MARGIN * vSize.x) + .5;
  return texture2D(uFace, clamp(on, 0., 1.), blur) * step(max(abs(on.x - .5), abs(on.y - .5)), .5);
}
#endif

void main() {
  float curl = vForm.y, low = 1. - vCell.y;
  vec4 sheet = paper(vCell, 0.);
  float grain = sheet.r / .886;                              // atlas papers have a mean of 226

  // Light comes from the upper left, so shadows fall to the lower right on every sheet, however it is turned.
  float lift = .022 + .02 * uFar + curl * .05 * low * low + uLift * .15;
  vec2 fall = turn(vec2(lift * .75, -lift), vForm.x) / (vSize / .8);
  float shade = paper(vCell - fall, 3.2 + uLift * 1.6).a * .30 + paper(vCell - fall * .45, 1.6 + uLift * 2.).a * (.22 - .1 * uLift);

#ifdef OWN
  bool bare = vForm.z < -.5;                                 // a photo sticker: no sheet, its face is all there is, with a shape of its own
  vec4 shown = onFace(vLocal, -.6);
  if (bare) {
    grain = mix(1., texture2D(uSheets, vec2(.125, .75) + (vCell - .5) * vec2(.16, .32)).r / .886, .5);
    vec2 drop = turn(vec2(lift * .75, -lift), vForm.x);
    shade = onFace(vLocal - drop, 3.4 + uLift * 1.6).a * .30 + onFace(vLocal - drop * .45, 1.8 + uLift * 2.).a * (.24 - .1 * uLift);
  }
#endif

  // ---- the sheet's own look
  vec3 own = vTint.rgb;
#ifdef OWN
  if (bare) own = shown.rgb / max(shown.a, .004);
#endif
  vec3 near = own * mix(1., grain, .95) + (grain - 1.) * .12;

  // ---- from afar the paper takes on the painting; every sheet shows it slightly shifted, like a cut-out piece
  vec2 shift = (vec2(fract(vForm.w * 7.13), fract(vForm.w * 13.7)) - .5) * .07;
  // First only the broad colours soak in, like dye; the drawing itself becomes sharp near the end.
  float soak = 4. * (1. - smoothstep(.22, .72, uFar));
  vec2 at = (vWorld + shift) / uPanel, step_ = fwidth(vWorld) / uPanel;
  vec3 paint = picture(uPainting, uCrop, at, step_, soak);
  if (uAlive > 0.) {
    // The video is coarser than the painting. Only where it shows something else, compared at its own sharpness, it is used.
    float coarse = log2(float(textureSize(uPainting, 0).x) * uCrop.z / (float(textureSize(uMotion, 0).x) * uMotionCrop.z));
    vec3 now = picture(uMotion, uMotionCrop, at, step_, soak), gap = abs(now - picture(uPainting, uCrop, at, step_, max(soak, coarse)));
    paint = mix(paint, now, uAlive * smoothstep(.04, .10, max(gap.r, max(gap.g, gap.b))));
  }
  float tone = (fract(vForm.w * 29.3) - .5) * .085;          // papers stay a little different from each other
  vec3 far = (paint + tone) * mix(1., grain, .8);
  float k = smoothstep(.14, .84, uFar) * .93 * uSoak, glow = vLamp * uLit;
#ifdef OWN
  if (bare) k = smoothstep(.32, .86, uFar) * .93 * uSoak;    // a face in a photo should not turn yellow while one still looks at it
#endif
  k *= 1. - .6 * glow;                                       // a lit paper keeps more of its own colour from afar
  vec3 col = mix(near, far, k);

  // lit from behind like the paper of a lantern
  col = mix(col, col * vec3(1.1, 1.04, .9) + vec3(.20, .12, .02), glow * (.5 + .5 * uFar));
  col = mix(col, vec3(1., .88, .60), glow * uFar * .62);

  // bent paper: the lifted lower edge catches light, the bend above it is darker
  col *= 1. + curl * (.10 * smoothstep(.42, .1, vCell.y) - .09 * smoothstep(.2, .45, vCell.y) * smoothstep(.8, .5, vCell.y));
  // paper has a thickness: light rim at the top left, dark rim at the lower right
  vec2 rim = turn(vec2(-.012, .012) * (1. + uFar), vForm.x) / (vSize / .8);
  float edge = paper(vCell + rim, 1.).a - paper(vCell - rim, 1.).a;
#ifdef OWN
  if (bare) { vec2 r = turn(vec2(-.009, .009) * (1. + uFar), vForm.x); edge = onFace(vLocal + r, 0.).a - onFace(vLocal - r, 0.).a; }
#endif
  col -= edge * (.10 + .10 * uFar);

  // ---- writing
  float ink = .92 * (1. - .86 * smoothstep(.35, .85, uFar) * uSoak);
#ifdef OWN
  vec4 face = shown * ink;
  face.rgb *= mix(1., mix(1., grain, .6), sheet.a);
#else
  vec2 q = (vLocal - vInkBox.xy) / vInkBox.zw;
  vec2 inkUv = vInk.xy + vInk.zw * (clamp(q, -1., 1.) * .5 + .5);
  float cover = texture2D(uInk, inkUv, -.6).r;
  float soft = clamp(fwidth(cover) * .75, .08, .5);          // stays crisp when the letters are magnified
  cover = mix(cover, smoothstep(.45 - soft, .45 + soft, cover), .75) * step(max(abs(q.x), abs(q.y)), 1.);
  vec3 pen = vTint.a > .5 ? vec3(.99, .96, .89) : mix(vec3(.12, .10, .13), vec3(.10, .17, .40), step(.72, fract(vForm.w * 5.7)) * step(.62, dot(own, vec3(.299, .587, .114))))   /* blue ink only on light paper */;
  col = mix(col, pen, cover * ink);
#endif

  // ---- result, premultiplied: shadow, then paper
  float a = sheet.a;
#ifdef OWN
  if (bare) { a = shown.a; face = vec4(0.); }
#endif
  vec4 result = vec4(col * a, a + shade * (1. - a));
#ifdef OWN
  result = face + result * (1. - face.a);                    // pieces may stick out over the edge
#else
  if (vStick.w > -.5) {
    float cell = floor(vStick.w), way = (vStick.w - cell) * 6.28319; vec2 s = turn(vLocal - vStick.xy, way) / vStick.z, inside = step(abs(s), vec2(.5));
    vec2 grid = vec2(6., 4.), corner = vec2(mod(cell, 6.), 3. - floor(cell / 6.));
    vec2 under = s - turn(vec2(.008, -.014), vForm.x + way) / vStick.z;
    float ps = texture2D(uStickers, (corner + clamp(under + .5, .01, .99)) / grid, 1.5).a * .36 * (1. - k);
    result.rgb *= 1. - ps; result.a = max(result.a, ps);
    vec4 stick = texture2D(uStickers, (corner + clamp(s + .5, .01, .99)) / grid, -.4) * inside.x * inside.y;
    stick.a *= 1. - min(1., k * 1.08);                       // from afar it is gone: grey rims would lie on the painting like stains
    result = vec4(mix(stick.rgb, paint, k * .6) * stick.a, stick.a) + result * (1. - stick.a);
  }
#endif

  // ---- pin or tape
  if (vPin.x > -.5) {
    float high = 1. - uPinIn, size = (vPin.x > 2.5 ? .40 : .125) * (1. + high * 1.7);
    vec2 p = turn(vLocal - vPin.yz, vPin.w) / size;
    vec2 d = turn(vec2(.022, -.032) * (1. + high * 9.), vForm.x + vPin.w) / size * (vPin.x > 2.5 ? .25 : 1.);
    float ps = prop(vPin.x, p - d, 2.5 + high * 2.).a * (vPin.x > 2.5 ? .12 : .42) * (1. - high * high) * (1. - .55 * k);
    result.rgb *= 1. - ps; result.a = max(result.a, ps);
    vec4 pin = prop(vPin.x, p, 0.);
    if (vPin.x > 2.5) { pin.rgb = mix(pin.rgb, own, .12); pin.a *= .9; }
    pin.rgb = mix(pin.rgb, paint, k * .75);
    pin.a *= smoothstep(1., .75, high);
    result = vec4(pin.rgb * pin.a, pin.a) + result * (1. - pin.a);
  }
  result.rgb *= mix(mix(uLight.x, uLight.y, vWorld.x / uPanel.x), 1., glow) * (1. - (1. - ${DARK}) * vLamp * (1. - uLit));
#ifdef LIT
  result *= vLamp;
#endif
#ifdef OWN
  result *= uFade;
#endif
  gl_FragColor = result;
}`;

/** Warm light around a lit sheet, on top of its neighbours. */
export const glowVertex = /* glsl */`
attribute vec4 iPlace, iForm; varying vec2 vAt; varying vec2 vSize; varying float vLamp; uniform float uFar;
${LAMP}
void main() {
  vSize = iPlace.zw * .5; vLamp = lamp(iPlace.xy); vAt = position.xy * (iPlace.zw + 2.2);
  float c = cos(iForm.x), s = sin(iForm.x);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(iPlace.xy + mat2(c, s, -s, c) * vAt, 0., 1.);
}`;

export const glowFragment = /* glsl */`
varying vec2 vAt; varying vec2 vSize; varying float vLamp; uniform float uFar;
void main() {
  float away = length(max(abs(vAt) - vSize, 0.)), light = pow(max(0., 1. - away / 1.1), 2.4);
  gl_FragColor = vec4(vec3(1., .66, .28) * light * vLamp * mix(.34, .42, uFar), 0.);
}`;

/** Prints of the "나도요" stamp on the sheets of a panel. They shake with their sheet and sink into the picture like its writing. */
export const printVertex = /* glsl */`
attribute vec4 iPlace;    // centre, width, turn
attribute vec3 iSheet;    // centre of the sheet it is on, 1 = printed in white, + 2 = on a lit sheet
attribute vec3 iTint;     // colour of that sheet
uniform vec4 uKnock; uniform float uShape;
varying vec2 vUv; varying float vWhite; varying vec2 vWorld; varying vec3 vTint; varying float vDark;
${LAMP}
void main() {
  vDark = 1. - (1. - ${DARK}) * lamp(iSheet.xy) * step(iSheet.z, 1.5);
  float away = distance(iSheet.xy, uKnock.xy), late = uKnock.z - away * .06;
  float shake = late > 0. ? uKnock.w * exp(-away * .75 - late * 9.) * sin(late * 42.) : 0.;
  float c = cos(iPlace.w), s = sin(iPlace.w), a = cos(shake * .035), b = sin(shake * .035);
  vec2 p = iPlace.xy + mat2(c, s, -s, c) * (position.xy * iPlace.z * vec2(1., uShape));
  vWorld = iSheet.xy + mat2(a, b, -b, a) * (p - iSheet.xy) * (1. + shake * .06);
  vUv = uv; vWhite = mod(iSheet.z, 2.); vTint = iTint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vWorld, 0., 1.);
}`;

export const printFragment = /* glsl */`
uniform sampler2D uPrint; uniform float uFar; uniform vec2 uLight, uPanel; uniform vec3 uInks[2];
varying vec2 vUv; varying float vWhite; varying vec2 vWorld; varying vec3 vTint; varying float vDark;
void main() {
  vec4 print = texture2D(uPrint, vUv, -.7);
  float there = 1. - .86 * smoothstep(.35, .85, uFar), cover = print.a * .95;
  vec3 ink = mix(uInks[0], uInks[1], step(.5, vWhite)) , col = mix(vTint, ink, cover) * mix(uLight.x, uLight.y, vWorld.x / uPanel.x) * vDark;
  float a = max(cover, print.r * .94) * there;               // the paper's colour between the letters covers the handwriting
  gl_FragColor = vec4(col * a, a);
}`;

/** While a paper is in the hand: everything on the panel that does not have its colour steps back into the shade. */
export const guideVertex = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const guideFragment = /* glsl */`
uniform sampler2D uMatch; uniform float uShow; varying vec2 vUv;
void main() {
  float m = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) m += texture2D(uMatch, vUv + vec2(i, j) * vec2(.0055, .0031)).r / 9.;
  gl_FragColor = vec4(vec3(.09, .06, .07), .58 * uShow * (1. - smoothstep(.15, .7, m)));
}`;

/** Chalk outline where the paper would come to lie. */
export const outlineFragment = /* glsl */`
uniform float uShow; varying vec2 vUv;
void main() {
  vec2 p = (vUv - .5) * 1.12, d = abs(p) - .5;
  float far = max(d.x, d.y), along = d.x > d.y ? p.y : p.x, aa = fwidth(far);
  float line = smoothstep(.011 + aa, .011, abs(far + .012)), dash = smoothstep(.0, .12, sin(along * 56.) + .45);
  float inside = step(far, 0.);
  gl_FragColor = vec4(1., .97, .88, uShow * max(line * dash * .95, inside * .20));
}`;

/** One panel of the folding screen without its paper: silk border and backing board. */
export const boardVertex = /* glsl */`
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const boardFragment = /* glsl */`
uniform sampler2D uSilk, uPainting;
uniform vec2 uPanel, uLight; uniform float uFar, uBorder, uFold; uniform vec4 uCrop;
varying vec2 vAt;                                            // from the middle of the panel, in units
${LAMP}
void main() {
  vec2 mid = uPanel * .5, over = abs(vAt) - mid;
  float d = max(over.x, over.y), aa = fwidth(d);
  vec3 silk = texture2D(uSilk, vAt / 2.4).rgb * 1.15;
  silk *= .88 + .24 * smoothstep(0., .10, uBorder - d) * smoothstep(.0, .16, d);
  silk = mix(silk, vec3(.83, .66, .36), smoothstep(aa, 0., abs(d - .10) - .018) * .85);
  silk *= mix(.45, 1., smoothstep(0., .05 + aa, uBorder - over.x));      // hinge between two panels
  // board behind the sheets, in case a torn edge lets it show
  vec3 paint = texture2D(uPainting, uCrop.xy + clamp(vAt / uPanel + .5, .002, .998) * uCrop.zw).rgb;
  vec3 board = mix(vec3(.80, .74, .64), paint, .35 + .6 * uFar) * .8;
  vec3 col = mix(silk, board, smoothstep(aa, -aa, d)) * mix(uLight.x, uLight.y, vAt.x / uPanel.x + .5);
  col *= 1. - (1. - ${DARK}) * lamp(vAt + mid);
  float cover = smoothstep(-aa, aa, uBorder - over.y);                   // smooth slanted edges
  gl_FragColor = vec4(col * cover, cover);
}`;

/** The hanji wall behind, with the shadow of the folding screen. */
export const wallVertex = /* glsl */`
varying vec2 vWorld;
void main() { vWorld = (modelMatrix * vec4(position, 1.)).xy; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 0., 1.); }`;

export const wallFragment = /* glsl */`
uniform sampler2D uWall;
uniform vec4 uRows[2];                                       // middle and half size of every row of panels
uniform vec4 uRoom;                                          // middle and half size of everything
uniform float uFold, uNight;                                 // uNight: a topic is lit, the room is dark
varying vec2 vWorld;
float box(vec2 p, vec2 half_) { vec2 d = abs(p) - half_; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
void main() {
  // the wall paper is seen in two sizes, so that its fibres stay visible from afar without repeating like tiles
  vec3 col = mix(texture2D(uWall, vWorld / 7.).rgb, texture2D(uWall, vWorld / 26. + .37).rgb, .35 + .5 * uFold);
  // New Year morning light from the upper left
  vec2 q = (vWorld - uRoom.xy) / uRoom.zw;
  col *= mix(1.05, .86, smoothstep(-1.5, 1.7, q.x * .8 - q.y * .6));
  float dark = 0.;
  for (int i = 0; i < 2; i++) {
    if (uRows[i].z <= 0.) continue;
    vec2 p = vWorld - uRows[i].xy;
    vec2 fall = vec2(.28, -.42) * (1. + 1.6 * uFold);
    dark = max(dark, .28 * exp(-max(box(p - fall, uRows[i].zw), 0.) * mix(1.5, .75, uFold)) + .22 * exp(-max(box(p, uRows[i].zw), 0.) * 9.));
  }
  gl_FragColor = vec4(col * (1. - dark) * mix(vec3(1.), vec3(.25, .22, .24), uNight), 1.);
}`;

/** Red thread, see threads.ts. The strip runs along x (0..1), its two edges are y = -1 and 1. */
export const threadVertex = /* glsl */`
attribute vec3 iA, iB;    // its ends in wall space
attribute vec4 iHang;     // how far its middle hangs down and aside, seed, opacity
attribute vec4 iLook;     // thickness, 1 = its shadow, 1 = a stitch or knot, 1 = lit
uniform vec2 uScreen; uniform float uUnit, uWide, uDark; // size of the screen and of a unit in CSS pixels
varying vec3 vAt;         // pixels from the middle line, pixels past an end, units along
varying float vHalf; varying vec2 vUp; varying vec4 vLook; varying vec2 vTone;
vec3 at(float t) {
  float b = 4. * t * (1. - t);
  vec3 p = mix(iA, iB, t) + vec3(iHang.y * b, -iHang.x * b, 0.);
  // on the paper at its ends, a little before it in between
  return p + iLook.y * vec3(.014, -.022, 0.) * (iLook.z > .5 ? .5 : 1. + 1.6 * b);
}
vec2 px(vec3 p) { vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.); return c.xy / c.w * uScreen * .5; }
void main() {
  float t = position.x, e = .004;
  vec2 here = px(at(t)), way = px(at(min(1., t + e))) - px(at(max(0., t - e)));
  way = length(way) > 1e-5 ? normalize(way) : vec2(1., 0.); vec2 up = vec2(-way.y, way.x);
  vHalf = max(uUnit * .0072 * iLook.x, .6 * sqrt(iLook.x));
  float room = vHalf + 1. + iLook.y * (1. + vHalf), past = (step(.5, t) * 2. - 1.) * step(.4999, abs(t - .5)) * iLook.z * room;
  here += up * position.y * room + way * past;
  vAt = vec3(position.y * room, max(0., abs(past)), t * distance(iA, iB)); vUp = up; vLook = iLook;
  // from afar threads are drawn more lightly, the pictures come first
  vTone = vec2(iHang.z, iHang.w * mix(1., .72, uWide) * (iLook.z > .5 ? 1. - smoothstep(.3, .8, 26. / uUnit) : 1.));
  gl_Position = vec4(here / uScreen * 2., 0., 1.);
}`;

export const threadFragment = /* glsl */`
uniform float uDark;
varying vec3 vAt; varying float vHalf; varying vec2 vUp; varying vec4 vLook; varying vec2 vTone;
void main() {
  float d = length(vec2(vAt.x, vAt.y));
  if (vLook.y > .5) {
    gl_FragColor = vec4(0., 0., 0., .42 * vTone.y * smoothstep(vHalf * 2. + 1., vHalf * .4, d)); return;
  }
  float cover = smoothstep(vHalf + .55, vHalf - .55, d) * vTone.y, v = clamp(vAt.x / vHalf, -1., 1.), near = smoothstep(1., 2.2, vHalf);
  // two strands twisted around each other
  float twist = sin(vAt.z * 118. + v * 1.9 + vTone.x * 9.) * near;
  vec3 n = normalize(vec3(vUp * (v + twist * .22), sqrt(max(.05, 1. - v * v)))), light = normalize(vec3(-.42, .72, .62));
  float day = max(0., dot(n, light)), shine = pow(max(0., dot(n, normalize(light + vec3(0., 0., 1.)))), 22.) * (.75 + .25 * sin(vAt.z * 5. + vTone.x * 20.));
  vec3 col = vec3(.80, .065, .06) * (.38 + .82 * day) * (1. + .16 * twist) + vec3(1., .74, .62) * shine * .5 * near;
  col = mix(vec3(.76, .07, .06), col, .35 + .65 * near) * (1. - .62 * uDark * (1. - vLook.w));
  gl_FragColor = vec4(col * cover, cover);
}`;
