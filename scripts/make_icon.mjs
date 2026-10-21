// make_icon.mjs — renders the 512x512 Lens icon (no text): Hopper on a lily pad in the pond.
//   node scripts/make_icon.mjs   -> art/icon/lens-icon-512.png (+ a circle-cropped check image)
import { chromium } from "playwright";
import fs from "node:fs";

const src = fs.readFileSync("src/host.ts", "utf8");
const frog = src.slice(src.indexOf("<svg"), src.indexOf("</svg>") + 6).replace(/class="tongue"/, 'class="tongue" style="display:none"');

const html = `<!doctype html><html><body style="margin:0">
<div id="icon" style="width:512px;height:512px;position:relative;overflow:hidden;background:radial-gradient(120% 100% at 50% 0%, #b9ecf6 0%, #5cc4d9 45%, #2b8db4 100%)">
<svg width="512" height="512" viewBox="0 0 512 512" style="position:absolute;inset:0">
  <defs>
    <radialGradient id="pad" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#9be884"/><stop offset="1" stop-color="#55b94f"/></radialGradient>
  </defs>
  <!-- ripples -->
  <g fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="5">
    <ellipse cx="256" cy="372" rx="226" ry="84"/><ellipse cx="256" cy="372" rx="178" ry="64" stroke-opacity=".25"/>
  </g>
  <g stroke="#fff" stroke-opacity=".5" stroke-width="6" stroke-linecap="round">
    <line x1="58" y1="118" x2="118" y2="118"/><line x1="380" y1="96" x2="452" y2="96"/><line x1="410" y1="150" x2="450" y2="150"/>
  </g>
  <!-- small pads + lotus -->
  <ellipse cx="88" cy="214" rx="46" ry="22" fill="#3f9a45"/><path d="M88 206 m-46 0 a46 20 0 1 0 92 0 a46 20 0 1 0 -92 0" fill="#6fcf5f"/>
  <ellipse cx="432" cy="236" rx="38" ry="18" fill="#3f9a45"/><ellipse cx="432" cy="230" rx="38" ry="17" fill="#6fcf5f"/>
  <g transform="translate(88 196)"><ellipse cx="-11" cy="0" rx="8" ry="15" fill="#ff9cc2" transform="rotate(-35)"/><ellipse cx="11" cy="0" rx="8" ry="15" fill="#ff9cc2" transform="rotate(35)"/><ellipse cx="0" cy="-6" rx="8" ry="16" fill="#ffb8d4"/><circle cx="0" cy="4" r="5" fill="#ffd84a"/></g>
  <!-- the big lily pad (with its notch) -->
  <ellipse cx="256" cy="392" rx="196" ry="70" fill="rgba(20,80,100,.25)"/>
  <path d="M256 370 L424 340 A190 66 0 1 1 330 312 Z" fill="#3f9a45" transform="translate(0 10)"/>
  <path d="M256 370 L424 340 A190 66 0 1 1 330 312 Z" fill="url(#pad)"/>
  <g stroke="#fff" stroke-opacity=".3" stroke-width="5" stroke-linecap="round">
    <line x1="256" y1="370" x2="96" y2="356"/><line x1="256" y1="370" x2="140" y2="414"/><line x1="256" y1="370" x2="270" y2="430"/><line x1="256" y1="370" x2="396" y2="412"/>
  </g>
  <!-- sparkles -->
  <g fill="#fff"><path d="M420 60 l8 22 22 8 -22 8 -8 22 -8 -22 -22 -8 22 -8z"/><path d="M78 300 l5 14 14 5 -14 5 -5 14 -5 -14 -14 -5 14 -5z" opacity=".85"/></g>
</svg>
<div style="position:absolute;left:96px;top:62px;width:320px;height:320px">${frog.replace("<svg ", '<svg width="320" height="320" ')}</div>
</div></body></html>`;

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
await p.setContent(html);
await p.locator("#icon").screenshot({ path: "art/icon/lens-icon-512.png" });
await p.evaluate(() => (document.getElementById("icon").style.borderRadius = "50%"));
await p.locator("#icon").screenshot({ path: "art/icon/lens-icon-circle-check.png", omitBackground: true });
await b.close();
console.log("art/icon/lens-icon-512.png");
