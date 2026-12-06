// Builds the PoliHack pitch deck, white version (English, few words, light app screenshots).
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const OUT = process.argv[2];
// Images live one folder up: pitch/pipeline-mono.png and pitch/ui-light/*.png.
const SHOT = (f) => f === "pipeline-mono.png" ? path.join(__dirname, "..", f)
  : path.join(__dirname, "..", "ui-light", f === "invoice.png" ? "demo-invoice.png" : f);

// The app's light theme: ink on white, EU road-sign blue, sign yellow only for the UIT.
const THEME = {
  name: "Copilot Light",
  headFontFace: "Arial",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "0A0A0A", lt1: "FFFFFF", dk2: "4A5058", lt2: "ECEEF1",
    accent1: "0B4EA2", accent2: "FFCE00", accent3: "1C7C3C", accent4: "D7261E", accent5: "5F6670", accent6: "D3D7DD",
    hlink: "0B4EA2", folHlink: "5F6670",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.title = "CargoPass pitch";
pres.author = "Team HouseOfHalTech";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const BG = C.background1, INK = C.text1, SOFT = C.text2, SURFACE = C.background2;
const BLUE = C.accent1, YELLOW = C.accent2, GREEN = C.accent3, RED = C.accent4, MUTED = C.accent5, LINE = C.accent6;

async function icon(name, color, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(lu[name], { color: "#" + color, size: String(size) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

pres.defineSlideMaster({ title: "TITLE", background: { color: BG } });
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: BG },
  objects: [
    { text: { text: "CargoPass, PoliHack v20", options: { x: 0.6, y: 6.95, w: 6, h: 0.3, fontSize: 10, color: MUTED, margin: 0 } } },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.6, w: 12.1, h: 0.9, fontSize: 34, bold: true, color: INK, fontFace: "Arial", margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
  slideNumber: { x: 12.2, y: 6.95, w: 0.5, h: 0.3, fontSize: 10, color: MUTED, align: "right" },
});

const content = (section, title) => {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  return s;
};
const text = (s, t, o) => s.addText(t, { isTextBox: true, margin: 0, valign: "top", ...o });
const card = (s, x, y, w, h, fill, name) =>
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.15, fill: { color: fill }, line: { color: fill }, objectName: name });
const shot = (s, file, x, y, w, h, alt, name) => {
  s.addImage({ path: SHOT(file), x, y, w, h, altText: alt, objectName: name });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { type: "none" }, line: { color: LINE, width: 1 }, objectName: name + " frame" });
};
const iconCircle = async (s, x, y, d, iconName, fill, fg, name) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill }, objectName: name });
  const p = d * 0.25;
  s.addImage({ data: await icon(iconName, fg), x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: name + " icon" });
};
const iconRow = async (s, x, y, w, iconName, head, sub, name) => {
  await iconCircle(s, x, y, 0.55, iconName, HEX.accent1, HEX.lt1, name);
  text(s, head, { x: x + 0.8, y: y - 0.02, w: w - 0.8, h: 0.35, fontSize: 18, bold: true, color: INK });
  if (sub) text(s, sub, { x: x + 0.8, y: y + 0.36, w: w - 0.8, h: 0.6, fontSize: 15, color: MUTED });
};
// Phone screenshot in a thin frame; width follows the 780x1628 screenshot.
const phone = (s, x, y, h, name) => {
  const w = (h * 780) / 1628;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.1, y: y - 0.1, w: w + 0.2, h: h + 0.2, rectRadius: 0.25, fill: { color: BG }, line: { color: INK, width: 2 }, objectName: name + " frame" });
  s.addImage({ path: SHOT("driver-trip.png"), x, y, w, h, altText: "Driver app: UIT code, QR code and the days it stays valid", objectName: name });
  return w;
};

(async () => {
  // 1. Title
  pres.addSection({ title: "Opening" });
  let s = pres.addSlide({ masterName: "TITLE", sectionTitle: "Opening" });
  text(s, "CargoPass", { x: 0.8, y: 2.0, w: 7.5, h: 1.2, fontSize: 60, bold: true, color: INK, fontFace: "Arial" });
  text(s, "Reads the supplier's invoice and sends the UIT code to the driver's phone.", { x: 0.8, y: 3.4, w: 7.3, h: 1.3, fontSize: 26, color: SOFT });
  text(s, "Team HouseOfHalTech, PoliHack v20, AppDev", { x: 0.8, y: 6.2, w: 7.5, h: 0.4, fontSize: 14, color: MUTED });
  phone(s, 9.45, 0.55, 6.4, "Driver UIT screenshot");
  s.addNotes("Goods coming into Romania by truck need a UIT code from ANAF. Our app reads the supplier's invoice, declares the transport and puts the code on the driver's phone.");

  // 2. Fines
  pres.addSection({ title: "Problem" });
  s = content("Problem", "ANAF has fined e-Transport mistakes 61 million lei");
  text(s, "3,357", { x: 0.6, y: 1.8, w: 3.6, h: 1.1, fontSize: 64, bold: true, color: BLUE, fontFace: "Arial" });
  text(s, "sanctions and warnings,\n2024 to March 2026", { x: 0.6, y: 2.95, w: 3.6, h: 0.7, fontSize: 16, color: MUTED });
  text(s, "61M lei", { x: 4.5, y: 1.8, w: 3.4, h: 1.1, fontSize: 64, bold: true, color: RED, fontFace: "Arial" });
  text(s, "in fines over the same period", { x: 4.5, y: 2.95, w: 3.4, h: 0.7, fontSize: 16, color: MUTED });
  await iconRow(s, 0.6, 4.1, 7.3, "LuBanknote", "20,000 lei is the lowest fine", "for a company, per offence; the highest is 100,000 lei");
  await iconRow(s, 0.6, 5.3, 7.3, "LuPackage", "Over 183M lei of goods confiscated", "Repeat offences in 12 months: 15%, 50%, then 100% of the undeclared goods");
  s.addChart(pres.charts.BAR, [{ name: "Fines", labels: ["2024", "2025", "Q1 2026"], values: [25, 26, 10] }], {
    x: 8.3, y: 1.8, w: 4.4, h: 4.6, barDir: "col",
    chartColors: [HEX.accent4], showValue: true, dataLabelPosition: "outEnd", dataLabelColor: HEX.dk1, dataLabelFontSize: 16, dataLabelFormatCode: "0\"M\"",
    dataLabelFontFace: "+mn-lt", showTitle: true, title: "Fines in million lei", titleColor: HEX.accent5, titleFontSize: 14, titleFontFace: "+mn-lt",
    catAxisLabelColor: HEX.accent5, catAxisLabelFontSize: 14, catAxisLabelFontFace: "+mn-lt", valAxisHidden: true,
    valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: false, showLegend: false, barGapWidthPct: 60,
  });
  text(s, "Source: ANAF Antifraud figures reported by startupcafe.ro and neofisc.ro, 2024 to March 2026.",{ x: 0.6, y: 6.55, w: 12.1, h: 0.3, fontSize: 10, color: MUTED });
  s.addNotes("From 2024 to the end of March 2026 ANAF's Antifraud gave 3,357 sanctions and warnings for e-Transport and about 61 million lei in fines: 24.9 million in 2024, 26.2 million in 2025 and about 10 million in the first quarter of 2026. Over 183 million lei of goods were confiscated, most of it in 2024, before the November 2024 rules removed confiscation on a first offence. For a company the fine is 20,000 to 100,000 lei per offence. Most fines are for no UIT, an expired UIT, or transit goods unloaded in Romania.");

  // 3. Scale
  s = content("Problem", "Goods trucked in from abroad\nover 500 kg or 10,000 lei need a UIT");
  text(s, "2.82 million", { x: 0.6, y: 1.9, w: 7.3, h: 1.6, fontSize: 88, bold: true, color: BLUE, fontFace: "Arial" });
  text(s, "UIT codes issued by ANAF in March 2025", { x: 0.6, y: 3.6, w: 7, h: 0.5, fontSize: 20, color: SOFT });
  await iconRow(s, 0.6, 4.8, 7, "LuTruck", "Who declares", "The owner of the goods. Forwarders often do it for their clients.");
  card(s, 8.2, 1.9, 4.5, 2.0, SURFACE, "Companies card");
  text(s, "37,011", { x: 8.55, y: 2.15, w: 3.9, h: 0.9, fontSize: 48, bold: true, color: INK, fontFace: "Arial" });
  text(s, "companies declared that month", { x: 8.55, y: 3.1, w: 3.9, h: 0.5, fontSize: 16, color: MUTED });
  card(s, 8.2, 4.2, 4.5, 2.0, SURFACE, "International card");
  text(s, "About 700,000", { x: 8.55, y: 4.45, w: 3.9, h: 0.9, fontSize: 40, bold: true, color: INK, fontFace: "Arial" });
  text(s, "were for international transport (our estimate)", { x: 8.55, y: 5.4, w: 3.9, h: 0.6, fontSize: 16, color: MUTED });
  s.addNotes("In March 2025 ANAF issued 2.82 million UIT codes. 37,011 companies declared that month, 78% of them for international transport. Our estimate is about 700,000 international UITs a month.");

  // 4. Labour
  s = content("Problem", "Typing the invoice in is the slow part");
  card(s, 0.6, 1.9, 3.9, 4.5, SURFACE, "Software price card");
  text(s, "€94", { x: 0.95, y: 2.2, w: 3.3, h: 1.2, fontSize: 72, bold: true, color: BLUE, fontFace: "Arial" });
  text(s, "a year + VAT: cheapest\nSmartBill plan + e-Transport", { x: 0.95, y: 3.5, w: 3.3, h: 0.8, fontSize: 16, color: INK });
  text(s, "Oblio includes e-Transport for free.", { x: 0.95, y: 4.5, w: 3.3, h: 0.7, fontSize: 16, color: MUTED });
  text(s, "Neither reads a foreign invoice.", { x: 0.95, y: 5.4, w: 3.3, h: 0.7, fontSize: 16, bold: true, color: INK });
  text(s, "One case from an accountant we spoke to", { x: 5.0, y: 1.9, w: 7.7, h: 0.4, fontSize: 14, color: MUTED });
  const steps = [["4", "invoices from France"], ["2", "UITs, one per delivery address"], ["36 min", "from the e-mail to the UITs"]];
  for (let i = 0; i < 3; i++) {
    const x = 5.0 + i * 2.65, hi = i === 2;
    card(s, x, 2.4, 2.2, 1.9, hi ? BLUE : SURFACE, "Case step " + (i + 1));
    text(s, steps[i][0], { x: x + 0.2, y: 2.6, w: 1.8, h: 0.8, fontSize: 40, bold: true, color: hi ? BG : INK, fontFace: "Arial" });
    text(s, steps[i][1], { x: x + 0.2, y: 3.45, w: 1.8, h: 0.75, fontSize: 14, color: hi ? BG : MUTED });
    if (i < 2) s.addImage({ data: await icon("LuArrowRight", HEX.accent5), x: x + 2.25, y: 3.15, w: 0.35, h: 0.35, objectName: "Arrow " + (i + 1) });
  }
  await iconRow(s, 5.0, 4.75, 3.7, "LuKeyboard", "Typed by hand", "into ANAF's SPV portal");
  await iconRow(s, 8.9, 4.75, 3.8, "LuMessageCircle", "Sent on WhatsApp", "the UIT goes to the driver");
  s.addNotes("SmartBill's cheapest plan with e-Transport starts at about 94 euro a year plus VAT, and Oblio's e-Transport is free. Neither reads a foreign invoice or a CMR, so someone types them in. In the case we saw, 4 French invoices became 2 UITs, split by delivery address. It took about 36 minutes, with Excel and an AI chat, and the data was still typed into SPV by hand.");

  // 5. Gap
  s = content("Problem", "Purchases are still typed in by hand");
  card(s, 0.6, 1.9, 5.9, 4.5, SURFACE, "Sales column");
  await iconCircle(s, 1.0, 2.3, 0.8, "LuCheck", HEX.accent3, HEX.lt1, "Sales check");
  text(s, "Sales", { x: 1.0, y: 3.5, w: 5.1, h: 0.6, fontSize: 30, bold: true, color: INK, fontFace: "Arial" });
  text(s, "SmartBill, Oblio and Saga build the declaration from the invoice the company issued.", { x: 1.0, y: 4.3, w: 5.1, h: 1.2, fontSize: 18, color: MUTED });
  card(s, 6.83, 1.9, 5.9, 4.5, BLUE, "Purchases column");
  await iconCircle(s, 7.23, 2.3, 0.8, "LuX", HEX.lt1, HEX.accent1, "Purchases cross");
  text(s, "Purchases", { x: 7.23, y: 3.5, w: 5.1, h: 0.6, fontSize: 30, bold: true, color: BG, fontFace: "Arial" });
  text(s, "Oblio and Saga can declare them, but someone types the foreign invoice and CMR in. None of them reads it.", { x: 7.23, y: 4.3, w: 5.1, h: 1.2, fontSize: 18, color: BG });
  s.addNotes("For goods you sell, billing software builds the declaration from the invoice it issued. For goods you buy abroad, Oblio and Saga let you declare too, but someone has to type the supplier's invoice and CMR in, because none of them reads it. That is the part we automate.");

  // 6. Flow
  pres.addSection({ title: "App" });
  s = content("App", "How it works");
  const pw = 10.4, ph = (pw * 860) / 2000;
  s.addImage({ path: SHOT("pipeline-mono.png"), x: (13.333 - pw) / 2, y: 1.6, w: pw, h: ph, altText: "Pipeline: invoice and CMR, AI reading, checks and review, ANAF simulator, UIT code, driver app and truck change or delivery; ANAF's XSD schema and business rules feed the checks and the simulator", objectName: "Pipeline diagram" });
  text(s, "The model only fills in fields. Our code checks them, and a person approves before anything is sent.", { x: 0.6, y: 6.4, w: 12.1, h: 0.4, fontSize: 16, color: SOFT });
  s.addNotes("The operator uploads a photo or PDF of the invoice and the CMR. Ministral 3B on our own laptop reads the fields in seconds. Our code checks them against ANAF's official schema and business rules, and the operator fixes what is flagged. The ANAF simulator validates the XML like ANAF does and returns a UIT, valid 15 days from the transport date. The driver sees the code and the QR, and reports a truck change or the delivery.");

  // 7. Review
  s = content("App", "The operator fixes only the flagged fields");
  const invH = 4.3, invW = (invH * 800) / 1130;
  shot(s, "invoice.png", 0.6, 1.9, invW, invH, "German supplier invoice used in the demo", "Invoice photo");
  s.addImage({ data: await icon("LuArrowRight", HEX.accent1), x: 0.6 + invW + 0.2, y: 3.95, w: 0.45, h: 0.45, objectName: "Invoice to review arrow" });
  const revX = 0.6 + invW + 0.85, revW = 4.6, revH = (revW * 1500) / 1800;
  shot(s, "operator-review.png", revX, 1.9, revW, revH, "Review screen: UIT required, 2 errors, 1 warning", "Review screenshot");
  const rowX = revX + revW + 0.4, rowW = 12.73 - rowX;
  await iconRow(s, rowX, 1.95, rowW, "LuScale", "UIT needed?", "Checked against 500 kg and 10,000 lei");
  await iconRow(s, rowX, 3.55, rowW, "LuBadgeCheck", "ANAF rules", "Schema and business rules run before sending");
  await iconRow(s, rowX, 5.15, rowW, "LuFileText", "Source", "Each field links to the page it came from");
  s.addNotes("Here the plate has spaces and one NC code is missing, so those two fields are red. The gross weight differs from the CMR, which is a warning. Everything else was read from the invoice.");

  // 8. UIT to driver
  s = content("App", "From approval to the driver's phone");
  const xmlW = 5.0, xmlH = (xmlW * 1290) / 1800;
  shot(s, "operator-xml.png", 0.6, 1.85, xmlW, xmlH, "Declaration XML valid against ANAF schema v2, with a Send to ANAF button", "Declaration screenshot");
  text(s, "1  The XML passes ANAF's schema", { x: 0.6, y: 1.85 + xmlH + 0.15, w: xmlW, h: 0.4, fontSize: 15, color: INK, bold: true });
  const decW = 4.0, decH = (decW * 793) / 1800;
  shot(s, "operator-declared.png", 5.95, 1.85, decW, decH, "Shipment declared, with its UIT, valid 15 days from the transport date", "Office UIT screenshot");
  text(s, "2  The ANAF simulator returns a UIT", { x: 5.95, y: 1.85 + decH + 0.15, w: decW, h: 0.4, fontSize: 15, color: INK, bold: true });
  await iconRow(s, 5.95, 4.45, decW, "LuWifiOff", "Driver app", "Romanian or English, works offline, reminds before the UIT expires");
  const phW = phone(s, 10.45, 1.85, 4.6, "Driver UIT screenshot");
  text(s, "3  The driver sees it", { x: 10.35, y: 6.6, w: phW + 0.4, h: 0.3, fontSize: 15, color: INK, bold: true });
  s.addNotes("The declaration is built as ANAF's XML and checked against the official schema. Our ANAF simulator uses ANAF's own rules and answers. The UIT shows up on the driver's phone within seconds, with a QR code and the days left. The driver can report a truck change or mark the load delivered.");

  // 9. Accuracy
  s = content("App", "How well the model reads");
  text(s, "98%", { x: 0.6, y: 1.9, w: 6.0, h: 2.0, fontSize: 115, bold: true, color: BLUE, fontFace: "Arial" });
  text(s, "of fields read right", { x: 0.6, y: 4.1, w: 6.0, h: 0.5, fontSize: 24, bold: true, color: INK });
  text(s, "649 of 662 checks on 26 documents in 11 languages, including 5 real papers. Ministral 3B on a laptop, seconds per document.", { x: 0.6, y: 4.65, w: 5.8, h: 1.0, fontSize: 16, color: MUTED });
  text(s, "Tuned on these documents. The 3x slower Qwen 3.5 9B scored 99.7%.", { x: 0.6, y: 5.75, w: 5.8, h: 0.3, fontSize: 12, color: MUTED, italic: true });
  await iconRow(s, 7.0, 2.0, 5.7, "LuBot", "The model sends nothing", "Code double-checks every number against the paper and ANAF's rules");
  await iconRow(s, 7.0, 3.45, 5.7, "LuCircleAlert", "Missing means empty", "A value it cannot read stays empty and is flagged");
  await iconRow(s, 7.0, 4.9, 5.7, "LuHistory", "Audit log", "Records what was read, who changed it and who approved");
  s.addNotes("Ministral 3B, a small model running on an ordinary laptop, read 649 of 662 fields right on 26 documents in 11 languages, five of them real papers, in seconds per document. Seven fields stayed empty and six were wrong, for example both truck plates in one field. That is why the model never sends anything: our code double-checks every number, and anything it cannot confirm is flagged for the operator. The bigger Qwen 3.5 9B scored 99.7%, but it is three times slower; switching is one setting. We tuned the prompt and the code on these documents, so the next step is a fresh test set.");

  // 10. Pricing
  pres.addSection({ title: "Business" });
  s = content("Business", "Pricing we propose");
  const tiers = [
    ["LuStore", "Free", "up to 30 UIT a month", "Small importers"],
    ["LuBuilding2", "€5", "a month, up to 300 UIT", "Companies buying from other EU countries"],
    ["LuUsers", "€19", "a month per client company", "Forwarders and accounting firms"],
  ];
  for (let i = 0; i < 3; i++) {
    const x = 0.6 + i * 4.18, hi = i === 2;
    card(s, x, 1.9, 3.85, 4.5, hi ? BLUE : SURFACE, "Tier " + (i + 1));
    await iconCircle(s, x + 0.35, 2.25, 0.8, tiers[i][0], hi ? HEX.lt1 : HEX.accent1, hi ? HEX.accent1 : HEX.lt1, "Tier icon " + (i + 1));
    text(s, tiers[i][3], { x: x + 0.35, y: 3.3, w: 3.15, h: 0.9, fontSize: 18, bold: true, color: hi ? BG : INK });
    text(s, tiers[i][1], { x: x + 0.35, y: 4.4, w: 3.15, h: 1.0, fontSize: 54, bold: true, color: hi ? BG : BLUE, fontFace: "Arial" });
    text(s, tiers[i][2], { x: x + 0.35, y: 5.45, w: 3.15, h: 0.5, fontSize: 15, color: hi ? BG : MUTED });
  }
  text(s, "On a real case: about 18 minutes per UIT by hand, under 2 minutes of reading in our app.", { x: 0.6, y: 6.55, w: 12.1, h: 0.35, fontSize: 13, color: MUTED });
  s.addNotes("Forwarders declare for their clients many times a day, so they pay per client. We have no data yet on what customers would pay; the two smaller tiers cost no more than SmartBill's e-Transport setup.");

  // 11. Roadmap
  s = content("Business", "What comes after the hackathon");
  s.addShape(pres.shapes.LINE, { x: 1.0, y: 3.0, w: 11.2, h: 0, line: { color: LINE, width: 2 }, objectName: "Timeline" });
  const road = [
    ["Now", "This demo: invoice to UIT to driver, with the ANAF simulator"],
    ["Next", "Real ANAF filing with the company certificate, invoices from e-mail, export to Saga"],
    ["Then", "Several client companies in one account, GPS data to ANAF"],
    ["Later", "Hungary (EKÁER), Poland (SENT), and the EU eFTI platform from 9 July 2027"],
  ];
  for (let i = 0; i < 4; i++) {
    const x = 1.0 + i * 3.0, now = i === 0;
    s.addShape(pres.shapes.OVAL, { x: x - 0.2, y: 2.8, w: 0.4, h: 0.4, fill: { color: now ? BLUE : BG }, line: { color: now ? BLUE : MUTED, width: 2 }, objectName: "Milestone " + (i + 1) });
    text(s, road[i][0], { x: x - 0.2, y: 3.55, w: 2.7, h: 0.4, fontSize: 18, bold: true, color: now ? BLUE : MUTED });
    text(s, road[i][1], { x: x - 0.2, y: 4.05, w: 2.7, h: 2.0, fontSize: 18, color: INK });
  }
  s.addNotes("Sending to the real ANAF needs the company's qualified certificate, so that is the next step. From 9 July 2027 authorities in the EU must accept electronic freight data through eFTI.");

  // 12. Closing
  pres.addSection({ title: "Closing" });
  s = pres.addSlide({ masterName: "TITLE", sectionTitle: "Closing" });
  text(s, "The supplier's invoice goes in.", { x: 0.8, y: 2.0, w: 7.9, h: 0.9, fontSize: 32, color: INK, fontFace: "Arial" });
  text(s, "The UIT comes out\non the driver's phone.", { x: 0.8, y: 2.9, w: 7.9, h: 1.4, fontSize: 32, bold: true, color: BLUE, fontFace: "Arial" });
  s.addImage({ path: SHOT("driver-uit-card.png"), x: 8.9, y: 1.6, w: (4.13 * 716) / 780, h: 4.13, altText: "UIT card from the driver app", objectName: "UIT card" });
  s.addNotes("CargoPass: the supplier's invoice goes in, the UIT comes out on the driver's phone.");

  // 13. Thank you + sources
  s = content("Closing", "Thank you. Questions?");
  text(s, "Sources", { x: 0.6, y: 1.75, w: 12.1, h: 0.45, fontSize: 20, bold: true, color: INK });
  const sources = [
    ["Fines 2024 to Q1 2026", "ANAF Antifraud figures via startupcafe.ro, hotnews.ro, neofisc.ro"],
    ["Fine levels", "OUG 41/2022 and OUG 129/2024 (anaf.ro)"],
    ["UIT volume", "ANAF, March 2025, via cabinetexpert.ro"],
    ["Prices", "smartbill.ro, oblio.eu, revistabiz.ro (Procesio)"],
    ["eFTI", "European Commission, transport.ec.europa.eu"],
    ["AI accuracy", "Our own test: 26 documents, Ministral 3B, 6 Dec 2026"],
    ["Our own estimates", "About 700,000 international UITs a month, €94 a year + VAT, over 183M lei confiscated"],
  ];
  sources.forEach(([label, from], i) => {
    const y = 2.45 + i * 0.58;
    text(s, label, { x: 0.6, y, w: 3.2, h: 0.45, fontSize: 16, bold: true, color: INK });
    text(s, from, { x: 3.9, y, w: 8.8, h: 0.45, fontSize: 16, color: MUTED });
  });
  s.addNotes("Thank you. The sources for every number are on this slide; the full links are in our repository.");

  // 13. Backup: Lean Canvas (after the closing, for business questions)
  pres.addSection({ title: "Backup" });
  s = pres.addSlide({ masterName: "TITLE", sectionTitle: "Backup" });
  const lcH = 7.0, lcW = (lcH * 3600) / 2146;
  s.addImage({ path: require("path").join(__dirname, "..", "lean-canvas.png"), x: (13.333 - lcW) / 2, y: 0.25, w: lcW, h: lcH, altText: "Lean Canvas: problem, solution, unique value proposition, unfair advantage, customer segments, key metrics, channels, cost structure and revenue streams", objectName: "Lean Canvas" });
  s.addNotes("Backup slide for business questions: the Lean Canvas.");

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("written", OUT);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
