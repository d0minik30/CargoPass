const puppeteer = require("puppeteer-core");
const path = require("path");
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", headless: true });
  const p = await b.newPage();
  await p.setViewport({ width: 1800, height: 1000, deviceScaleFactor: 2 });
  await p.goto(require("url").pathToFileURL(path.join(__dirname, "canvas.html")).href);
  const over = await p.evaluate(() => [...document.querySelectorAll(".cell")].filter(c => c.scrollHeight > c.clientHeight + 1).map(c => c.className));
  console.log("overflowing:", over.join(", ") || "none");
  await p.screenshot({ path: process.argv[2], fullPage: true });
  await b.close();
})();
