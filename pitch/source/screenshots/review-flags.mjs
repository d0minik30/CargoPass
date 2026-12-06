// Review screenshot for the "operator fixes only the flagged fields" slide.
// Opens the newest shipment that needs review (the one made from docs/etransport/demo-shipment,
// with line 2's NC code missing and its gross weight misread) and saves ui-light/operator-review.png.
// Set SHOT_EMAIL and SHOT_PASSWORD to a test account on your own dev backend (used if the app asks to log in).
// If the web app has an old LAN API address baked in, also set SHOT_API_FROM (see cdp.mjs).
import { open } from "./cdp.mjs";

const OUT = new URL("../../ui-light", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const email = process.env.SHOT_EMAIL, password = process.env.SHOT_PASSWORD;
const b = await open({ width: 900, height: 1000, port: 9337 });
try {
  await b.goto("http://localhost:8081/");
  await b.waitFor("Needs you").catch(async () => {
    if (!email || !password) throw new Error("Set SHOT_EMAIL and SHOT_PASSWORD");
    await b.type('input[type="email"]', email);
    await b.type('input[type="password"]', password);
    await b.click("Log in");
    await b.waitFor("Needs you");
  });
  await b.sleep(1500);
  if (process.argv[2] === "probe") console.log(await b.evaluate("document.body.innerText.slice(0,1500)"));
  await b.click("Review shipment");
  await b.waitFor("TO FIX OR CHECK");
  await b.sleep(800);
  const top = await b.cardRect("UIT REQUIRED", false);
  const bottom = await b.cardRect("TO FIX OR CHECK", false);
  await b.shot(`${OUT}/operator-review.png`, b.union(top, bottom, 16));
} finally { b.close(); }
