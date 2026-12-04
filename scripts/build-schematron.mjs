/**
 * scripts/build-schematron.mjs
 *
 * What: compiles ANAF's official Schematron (.sch) into the files the backend runs:
 *       backend/src/modules/anaf/rules/schematron.xsl      (readable XSLT, from SchXslt)
 *       backend/src/modules/anaf/rules/schematron.sef.json (the same, compiled for SaxonJS)
 *       and copies ANAF's XSD next to them, so the backend (and its Docker image) has all rules in one folder.
 * Why:  SaxonJS cannot run .sch or plain .xsl; compiling once keeps the server start fast.
 * Run:  node scripts/build-schematron.mjs   (needs internet once: SchXslt 1.10.1 from Maven Central)
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

/** Extracts the xslt/ entries of a zip (a .jar) using its central directory; no external unzip tool needed. */
function unzipXsltFolder(zip, dest) {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(eocd + 16); // start of the central directory
  for (let n = zip.readUInt16LE(eocd + 10); n > 0; n--) {
    const method = zip.readUInt16LE(p + 10), size = zip.readUInt32LE(p + 20);
    const nameLen = zip.readUInt16LE(p + 28), extraLen = zip.readUInt16LE(p + 30), commentLen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!name.startsWith("xslt/") || name.endsWith("/")) continue;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + size);
    const file = join(dest, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, method === 8 ? inflateRawSync(raw) : raw);
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sch = join(root, "docs/etransport/anaf-reference/eTransport-validation_v2.0.2_20240812.sch");
const outDir = join(root, "backend/src/modules/anaf/rules");
const xslt3 = join(root, "backend/node_modules/xslt3/xslt3.js");
const JAR_URL = "https://repo1.maven.org/maven2/name/dmaus/schxslt/schxslt/1.10.1/schxslt-1.10.1.jar";

const work = mkdtempSync(join(tmpdir(), "schxslt-"));
const jar = join(work, "schxslt.jar");
const res = await fetch(JAR_URL);
if (!res.ok) throw new Error(`Download failed: ${res.status} ${JAR_URL}`);
writeFileSync(jar, Buffer.from(await res.arrayBuffer()));

unzipXsltFolder(readFileSync(jar), work);
const pipeline = join(work, "xslt/2.0/pipeline-for-svrl.xsl");
if (!existsSync(pipeline)) throw new Error(`Not found in jar: ${pipeline}`);

mkdirSync(outDir, { recursive: true });
const xsdName = "schema_ETR_v2_20230126.xsd";
copyFileSync(join(root, "docs/etransport/anaf-reference", xsdName), join(outDir, xsdName));
const xsl = join(outDir, "schematron.xsl");
const run = (args) => execFileSync(process.execPath, [xslt3, ...args], { stdio: "inherit" });
run([`-xsl:${pipeline}`, `-s:${sch}`, `-o:${xsl}`]);
run([`-xsl:${xsl}`, `-export:${join(outDir, "schematron.sef.json")}`, "-nogo", "-relocate:on"]);
console.log(`Wrote ${outDir}/schematron.xsl and schematron.sef.json`);
