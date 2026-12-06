import { afterEach, describe, expect, it, vi } from "vitest";
import { cmrOcrTotal, readPhotoOcr } from "../src/modules/shipments/photoOcr";
import { createTestServer, USER_A } from "./helpers";
import { createTestAi, testReading } from "./mockAi";

vi.mock("../src/modules/shipments/photoOcr", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/modules/shipments/photoOcr")>(),
  readPhotoOcr: vi.fn(),
}));

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const word = (text: string, x: number, y: number, width = 20) => ({ text, x, y, width, height: 14 });

afterEach(() => vi.mocked(readPhotoOcr).mockReset());

describe("photo OCR", () => {
  it("uses coordinates to separate weight and volume, even in reverse OCR order", () => {
    const header = [word("11", 1274, 685), word("Brutto", 1298, 685, 51), word("kg", 1355, 685), word("12", 1433, 685), word("m3", 1459, 685)];
    const total = [word("Summe", 62, 795), word("Total", 139, 795)];
    expect(cmrOcrTotal([...header, ...total, word("640", 1247, 795), word("1,5", 1435, 795)].reverse()))
      .toEqual({ grossKg: 640, volumeM3: 1.5 });
    expect(cmrOcrTotal([...header, ...total, word("1,5", 1435, 795)]))
      .toEqual({ grossKg: null, volumeM3: 1.5 });
  });

  it("sends the original photo and labelled OCR evidence, and recovers box 11 when AI confused it with volume", async () => {
    vi.mocked(readPhotoOcr).mockResolvedValue({ text: "Summe 640 1,5", cmrTotal: { grossKg: 640, volumeM3: 1.5 } });
    const ai = createTestAi(() => ({
      ...testReading("cmr", "2026-12-07"),
      totalGrossKg: 1.5,
      cmrWeight: { grossTotalKg: 1.5, grossRowsKg: [0.8, 0.7], volumeTotalM3: 1.5 },
    }));
    const provider = { ...ai, call: vi.fn(ai.call) };
    const server = await createTestServer({ ai: provider, env: { PHOTO_OCR_SCRIPT: "ocr.ps1" } });
    try {
      const session = await server.login(USER_A);
      const post = (url: string, payload?: object) => server.app.inject({ method: "POST", url, headers: session.auth, payload });
      const { id } = (await post("/shipments")).json();
      await post("/shipments/" + id + "/documents", { kind: "cmr", imageBase64: PNG });
      const result = await post("/shipments/" + id + "/extract");
      expect(result.statusCode).toBe(200);
      expect(provider.call.mock.calls[0]?.[0].image?.base64).toBe(PNG);
      expect(provider.call.mock.calls[0]?.[0].user).toContain("Box 12 | Volume m3 | 1.5");
      expect(result.json().checks).toContainEqual({ field: "goods", level: "ok", message: "CMR box 11 gross weight read by OCR: 640 kg" });
    } finally {
      await server.close();
    }
  });
});
