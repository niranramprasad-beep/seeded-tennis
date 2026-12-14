// Type that grows with the window (Niran, 2026-12-13; docs/LAYOUT_RULES.md
// "Big screens").
//
// Every plain font-size and line-height LENGTH in the built CSS, whether it
// came from a Tailwind class (text-sm, text-[15px], leading-6) or from
// app/globals.css, is rewritten from
//
//   font-size: 15px
// to
//   font-size: calc(15px + var(--type-grow, 0px) * 0.8824)
//
// --type-grow (app/globals.css) is a clamp(): 0 up to a 1440px-wide window,
// then a straight line to 3px at 2560 and no further. The factor is the
// size over 17, so body text set at 17px reads 20px at 2560 and every other
// size keeps its proportion to it (36px headings reach 42.4px). Below 1441px
// the added term is zero: nothing changes.
//
// Sizes under 13px also get a floor, --type-floor: nothing on a 1440px or
// wider window is set smaller than 13px, growing to 15.3px at 2560. Below
// 1440px the floor is 0 and the size is what it always was.
//
// Left alone: unitless line-heights (they follow the font size already),
// percentages, em, and anything that is already a calc()/clamp()/var(), so
// the home hero's own clamp and its 92px cap are untouched.
const LENGTH = /^(\d*\.?\d+)(px|rem)$/;
const BODY_PX = 17;
const FLOOR_PX = 13;

module.exports = () => ({
  postcssPlugin: "seeded-type-grow",
  Declaration(decl) {
    if (decl.prop !== "font-size" && decl.prop !== "line-height") return;
    const m = LENGTH.exec(decl.value.trim());
    if (!m) return;
    const px = m[2] === "rem" ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
    if (!(px > 0)) return;
    const grown = `calc(${m[1]}${m[2]} + var(--type-grow, 0px) * ${(px / BODY_PX).toFixed(4)})`;
    decl.value = decl.prop === "font-size" && px < FLOOR_PX ? `max(var(--type-floor, 0px), ${grown})` : grown;
  },
});
module.exports.postcss = true;
