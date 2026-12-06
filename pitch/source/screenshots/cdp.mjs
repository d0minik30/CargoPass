// Tiny CDP driver for headless Edge: open a page, act, and save clipped PNGs at 2x.
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function open({ width, height, mobile = false, port = 9333 }) {
  const proc = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "edge-"))}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pending = new Map();
  const listeners = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method) listeners.forEach((f) => f(m)); });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, (m) => (m.error ? rej(new Error(method + ": " + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  // The web app may have an old LAN API address baked in: SHOT_API_FROM=http://10.x.x.x:3000 sends it to SHOT_API_TO.
  const from = process.env.SHOT_API_FROM, to = process.env.SHOT_API_TO ?? "http://localhost:3000";
  if (from) {
    listeners.push((m) => { if (m.method === "Fetch.requestPaused") send("Fetch.continueRequest", { requestId: m.params.requestId, url: m.params.request.url.replace(from, to) }).catch(() => {}); });
    await send("Fetch.enable", { patterns: [{ urlPattern: `${from}/*` }] });
  }
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  const evaluate = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const waitFor = async (text, ms = 20000) => { for (let t = 0; t < ms; t += 250) { if (await evaluate(`document.body && document.body.innerText.includes(${JSON.stringify(text)})`)) return; await sleep(250); } throw new Error("timeout waiting for " + text); };
  const goto = async (url) => { await send("Page.navigate", { url }); await sleep(500); };
  // Click the smallest visible element whose own text (trimmed) equals or starts with `text`.
  const click = (text) => evaluate(`(() => { const t=${JSON.stringify(text)}.toLowerCase(); const els=[...document.querySelectorAll('button,a,[role=button],[role=tab],[role=link],[role=radio],[role=checkbox],[role=option],[role=menuitem]')].filter(e=>e.offsetParent!==null && ((e.innerText||'')+' '+(e.getAttribute('aria-label')||'')).toLowerCase().includes(t)); els.sort((a,b)=>a.innerText.length-b.innerText.length); const el=els[0]; if(!el) throw new Error('no button '+t); el.click(); return el.innerText.slice(0,40); })()`);
  const type = async (selector, text) => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`); await send("Input.insertText", { text }); };
  const key = async (k) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k }); };
  // Rect of the card (nearest ancestor with a background and rounded corners) around the element with `text`.
  const cardRect = (text, exact = true) => evaluate(`(() => { const t=${JSON.stringify(text)}; const els=[...document.querySelectorAll('body *')].filter(e=>e.offsetParent!==null && (${exact} ? (e.innerText||'').trim()===t : (e.innerText||'').includes(t))); els.sort((a,b)=>a.innerText.length-b.innerText.length); let c=els[0]; if(!c) throw new Error('no '+t); while(c.parentElement){ const s=getComputedStyle(c); if(parseFloat(s.borderTopLeftRadius)>4 && s.backgroundColor!=='rgba(0, 0, 0, 0)' && c.getBoundingClientRect().width>200) break; c=c.parentElement; } const r=c.getBoundingClientRect(); return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height}; })()`);
  const elRect = (text) => evaluate(`(() => { const t=${JSON.stringify(text)}; const els=[...document.querySelectorAll('body *')].filter(e=>e.offsetParent!==null && (e.innerText||'').trim()===t); els.sort((a,b)=>a.getBoundingClientRect().width*a.getBoundingClientRect().height-b.getBoundingClientRect().width*b.getBoundingClientRect().height); const r=els[0].getBoundingClientRect(); return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height}; })()`);
  const shot = async (file, clip) => {
    const params = { format: "png", captureBeyondViewport: true };
    if (clip) params.clip = { ...clip, scale: 1 };
    const { data } = await send("Page.captureScreenshot", params);
    writeFileSync(file, Buffer.from(data, "base64"));
    console.log("saved", file);
  };
  const union = (a, b, pad = 0) => { const x = Math.min(a.x, b.x) - pad, y = Math.min(a.y, b.y) - pad; return { x, y, width: Math.max(a.x + a.width, b.x + b.width) + pad - x, height: Math.max(a.y + a.height, b.y + b.height) + pad - y }; };
  const close = () => { ws.close(); proc.kill(); };
  return { send, evaluate, waitFor, goto, click, type, key, cardRect, elRect, shot, union, sleep, close };
}
