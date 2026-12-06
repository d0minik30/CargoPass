import { open } from "./cdp.mjs";

const OUT = new URL("../../ui-light", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
// A local test account on your own dev backend: set SHOT_EMAIL and SHOT_PASSWORD first.
const email = process.env.SHOT_EMAIL, password = process.env.SHOT_PASSWORD;
if (!email || !password) throw new Error("Set SHOT_EMAIL and SHOT_PASSWORD");
const step = process.argv[2] ?? "probe";
const b = await open({ width: 900, height: 1000, port: 9336 });
try {
  await b.goto("http://localhost:8081/");
  await b.waitFor("Log in");
  await b.type('input[type="email"]', email);
  await b.type('input[type="password"]', password);
  await b.click("Log in");
  await b.waitFor("NEEDS YOU");
  await b.sleep(1500);
  if (step === "inbox") {
    console.log(await b.evaluate("document.body.innerText"));
    console.log(await b.evaluate(`[...document.querySelectorAll("[role=button],button")].map(e=>e.getAttribute("aria-label")||e.innerText.slice(0,30)).join(" | ")`));
  } else {
    await b.click("Review shipment");
    await b.waitFor("NEEDS YOUR ATTENTION");
    await b.sleep(800);
  }
  if (step === "probe") {
    console.log(await b.evaluate("document.body.innerText"));
    console.log(await b.evaluate(`[...document.querySelectorAll('input,textarea')].map((i,n)=>n+':'+(i.getAttribute('aria-label')||i.placeholder)+'='+i.value).join('\\n')`));
  }
  if (step === "review") {
    const top = await b.cardRect("UIT REQUIRED", false);
    const bottom = await b.cardRect("PARTNER", false);
    await b.shot(`${OUT}/operator-review.png`, b.union(top, bottom, 16));
  }
  if (step === "review" || step === "send") {
    const fill = async (label, text) => { await b.evaluate(`(() => { const i=[...document.querySelectorAll('input')].filter(i=>(i.getAttribute('aria-label')||'').startsWith(${JSON.stringify(label)})).at(${label.startsWith("NC") ? 1 : 0}); i.focus(); i.select(); })()`); await b.send("Input.insertText", { text }); await b.evaluate("document.activeElement.blur()"); await b.sleep(600); };
    await fill("NC code", "32149000");
    await fill("Truck plate", "HUABC123");
    await b.sleep(500);
    console.log("values:", await b.evaluate(`[...document.querySelectorAll('input')].filter(i=>/^(NC code|Truck plate)/.test(i.getAttribute('aria-label')||'')).map(i=>i.value).join(' | ')`));
    await b.click("Kovács István");
    await b.sleep(800);
    await b.click("Approve declaration");
    await b.waitFor("SEND TO ANAF").catch(async (e) => { console.log(await b.evaluate("document.body.innerText")); await b.shot("fail.png"); throw e; });
    await b.sleep(800);
    console.log(await b.evaluate("document.body.innerText.slice(0,600)"));
    const top = await b.elRect("READY TO SEND").catch(() => null);
    const btn = await b.cardRect("SEND TO ANAF", false);
    const xml = await b.cardRect("DECLARATION XML", false);
    await b.shot(`${OUT}/operator-xml.png`, b.union(top ?? xml, { ...btn, width: xml.width, x: xml.x }, 16));
    if (step === "send") {
      await b.click("Send to ANAF");
      await b.waitFor("DAYS LEFT");
      console.log("declared again");
    }
  }
} finally { b.close(); }
