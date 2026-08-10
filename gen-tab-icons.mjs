// 从 lucide-static 生成 tabBar 图标（81×81 PNG，普通色 / 选中色）
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const lucideDir = path.dirname(require.resolve("lucide-static/package.json"));
const outDir = fileURLToPath(new URL("./miniapp/images/", import.meta.url));

const ICONS = [
  { name: "discover", file: "compass.svg" },
  { name: "saves", file: "bookmark.svg" },
  { name: "settings", file: "circle-user.svg" },
];
const NORMAL = "#8a857a";
const ACTIVE = "#b0342a";

for (const { name, file } of ICONS) {
  const svg = readFileSync(path.join(lucideDir, "icons", file), "utf8");
  // lucide 是 stroke 图标：转 fill + 替换颜色
  const toFill = (color) =>
    svg
      .replace('fill="none"', `fill="${color}"`)
      .replace('stroke="currentColor"', `stroke="${color}"`)
      .replaceAll('stroke-width="2"', 'stroke-width="0"')
      .replaceAll("stroke-linecap", "stroke-linecap-unused")
      .replaceAll("stroke-linejoin", "stroke-linejoin-unused");
  for (const [suffix, color] of [["", NORMAL], ["-active", ACTIVE]]) {
    const png = await sharp(Buffer.from(toFill(color)), { density: 72 * 6 })
      .resize(81, 81, { fit: "contain", background: "transparent" })
      .png()
      .toBuffer();
    writeFileSync(path.join(outDir, `tab-${name}${suffix}.png`), png);
    console.log(`tab-${name}${suffix}.png`, png.length, "bytes");
  }
}
