// Draws the intro video's captions as a band to sit under the phone screen (1170 x 450, 3x), one
// picture per caption, and the list of when each shows, in video time.
// Usage: node scripts/demo-captions.cjs <frames dir> <slow>
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const [dir, slowArg] = process.argv.slice(2);
const SLOW = Number(slowArg);
const stamps = JSON.parse(fs.readFileSync(path.join(dir, "stamps.json"), "utf8"));
const caps = JSON.parse(fs.readFileSync(path.join(dir, "captions.json"), "utf8"));
const out = path.join(dir, "captions");
fs.mkdirSync(out, { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const page = (c) => `<!doctype html><html><body style="margin:0;width:390px;height:150px;background:#05070d;overflow:hidden">
<div style="height:150px;box-sizing:border-box;border-top:2px solid rgba(198,255,61,.55);padding:16px 22px 0;display:flex;flex-direction:column;gap:8px;font-family:Inter,'Noto Sans','Noto Sans CJK SC',system-ui,sans-serif">
${c.title ? `<div style="font:800 13px/1 Inter,'Noto Sans',system-ui,sans-serif;letter-spacing:.14em;color:#c6ff3d;text-transform:uppercase">${esc(c.title)}</div>
<div style="font-weight:600;font-size:19px;line-height:1.3;color:#fff">${esc(c.sub)}</div>` : ""}
</div></body></html>`;

(async () => {
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const p = await browser.newPage({ viewport: { width: 390, height: 150 }, deviceScaleFactor: 3 });
  const files = [];
  const all = [{ at: stamps[0], title: "", sub: "" }, ...caps];
  for (let i = 0; i < all.length; i++) {
    await p.setContent(page(all[i]));
    // A caption that runs past the band would be cut off.
    const over = await p.evaluate(() => document.body.firstElementChild.scrollHeight > 150);
    if (over) throw new Error(`caption too long for the band: ${all[i].title}`);
    const f = path.join(out, `${String(i).padStart(3, "0")}.png`);
    await p.screenshot({ path: f });
    files.push(f);
  }
  await browser.close();
  // The band's timeline, in the video's time (recorded at SLOW of real speed).
  const end = stamps[stamps.length - 1];
  let list = "ffconcat version 1.0\n";
  all.forEach((c, i) => {
    const from = Math.max(c.at, stamps[0]);
    const to = i + 1 < all.length ? Math.max(all[i + 1].at, stamps[0]) : end + 1 / SLOW;
    list += `file ${path.basename(files[i])}\nduration ${Math.max(0.001, (to - from) * SLOW).toFixed(4)}\n`;
  });
  list += `file ${path.basename(files[files.length - 1])}\n`;
  fs.writeFileSync(path.join(out, "list.txt"), list);
  console.log(`${files.length} captions`);
})();
