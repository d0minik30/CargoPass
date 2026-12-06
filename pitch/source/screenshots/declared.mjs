import { mkdirSync } from "node:fs";
import { open } from "./cdp.mjs";

const OUT = new URL("../../ui-light", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(OUT, { recursive: true });
// A local test account on your own dev backend: set SHOT_EMAIL and SHOT_PASSWORD first.
const email = process.env.SHOT_EMAIL, password = process.env.SHOT_PASSWORD;
if (!email || !password) throw new Error("Set SHOT_EMAIL and SHOT_PASSWORD");
const step = process.argv[2] ?? "all";

if (step === "all" || step === "operator") {
  const b = await open({ width: 900, height: 1000 });
  try {
    await b.goto("http://localhost:8081/");
    await b.waitFor("Log in");
    await b.type('input[type="email"]', email);
    await b.type('input[type="password"]', password);
    await b.click("Log in");
    await b.waitFor("RUNNING");
    await b.click("RUNNING");
    await b.waitFor("Fliesen Weber");
    await b.click("Fliesen Weber GmbH →");
    await b.waitFor("DRIVER AND TRUCK");
    await b.sleep(800);
    const top = await b.elRect("DECLARED");
    const bottom = await b.cardRect("DRIVER AND TRUCK");
    await b.shot(`${OUT}/operator-declared.png`, b.union(top, bottom, 16));
  } finally { b.close(); }
}

if (step === "all" || step === "driver") {
  const b = await open({ width: 390, height: 844, mobile: true, port: 9334 });
  try {
    await b.goto("http://localhost:8081/?pane=driver");
    await b.waitFor("Kovács");
    await b.click("Kovács István");
    await b.waitFor("Cluj-Napoca");
    await b.click("HUABC123");
    await b.waitFor("DAYS LEFT");
    await b.sleep(800);
    const btn = await b.cardRect("TRUCK CHANGED", false);
    await b.shot(`${OUT}/driver-trip.png`, { x: 0, y: 0, width: 390, height: btn.y + btn.height + 24 });
    await b.shot(`${OUT}/driver-uit-card.png`, await b.cardRect("UIT CODE", false));
  } finally { b.close(); }
}
