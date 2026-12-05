/**
 * tests/mockAi.ts
 *
 * What: the AI provider of the tests. It answers each task by its id with a fixed, valid answer
 *       (the reading of the test invoice / CMR / e-mail; classify and extract by simple rules)
 *       and never touches the network. A test can pass its own `answer`.
 * Why:  tests run offline and give the same result every time. It returns a JSON STRING, like a
 *       real model, so the answer goes through the same parsing and validation. The app has no mock:
 *       it needs a real model.
 */
import type { AiProvider } from "../src/modules/ai/modelCall";
import type { DocumentReading, ReadKind } from "../src/modules/shipments/extraction";
import { romanianDate } from "../src/modules/shipments/declaration";

export type TestAnswer = (taskId: string, input: any) => unknown; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The test provider: `answer` per task (default: TEST_ANSWERS). */
export function createTestAi(answer: TestAnswer = defaultAnswer): AiProvider {
  return {
    name: "openai-compatible",
    model: "test-model",
    call: async (request) => JSON.stringify(answer(request.taskId, request.input)),
    isReachable: async () => true,
  };
}

const defaultAnswer: TestAnswer = (taskId, input) => {
  if (taskId === "shipment-extract") return testReading(input.kind, romanianDate());
  if (taskId === "classify") return classifyByRule(input);
  if (taskId === "extract") return extractByRule(input);
  throw new Error(`no test answer for task ${taskId}`);
};

/** The first label that appears in the text, else the first label. */
function classifyByRule(input: { text: string; labels: string[] }) {
  const text = input.text.toLowerCase();
  const found = input.labels.find((label) => text.includes(label.toLowerCase()));
  return {
    label: found ?? input.labels[0]!,
    confidence: found ? 0.9 : 0.3,
    reason: found ? `The text mentions "${found}".` : "No label is mentioned; picked the first one.",
  };
}

/** "field: value" lines; everything else is null. */
function extractByRule(input: { text: string; fields: string[] }) {
  const output: Record<string, string | null> = {};
  for (const field of input.fields) {
    const match = new RegExp(`\\b${field}\\s*[:=]\\s*([^\\n,;]+)`, "i").exec(input.text);
    output[field] = match ? match[1]!.trim().slice(0, 500) : null;
  }
  return output;
}

/**
 * What the test invoice and CMR say (eval/extract/*-fliesen-weber.png, the values of the test
 * shipment s-demo in fixtures.ts), with three planted problems for the checks.
 */
export function testReading(kind: ReadKind, today: string): DocumentReading {
  const empty: DocumentReading = {
    supplier: { name: null, country: null, taxId: null },
    goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, carrierCode: null, date: null },
    deliveryAddress: null,
    document: { number: null, date: null },
    totalGrossKg: null,
  };
  if (kind === "invoice") {
    return {
      ...empty,
      supplier: { name: "Fliesen Weber GmbH", country: "DE", taxId: "DE287451903" },
      goods: [
        { description: "Ceramic floor tiles 60x60", ncCode: "69072100", quantity: 720, unit: "KGM", netKg: 720, grossKg: 740, value: 9800, currency: "RON", nameRo: "PLACI CERAMICE PENTRU PARDOSEALA" },
        // Planted problem: no NC code on the invoice line.
        { description: "Tile adhesive, 25 kg bags", ncCode: null, quantity: 480, unit: "KGM", netKg: 480, grossKg: 500, value: 3100, currency: "RON", nameRo: "ADEZIV PENTRU PLACI CERAMICE" },
      ],
      document: { number: "RE-2026-04817", date: today },
      totalGrossKg: 1240,
      totalValue: 12900,
      ncLegend: [],
    };
  }
  if (kind === "request") {
    // The buyer's e-mail: the same truck, its trailer, and the crossing.
    return {
      ...empty,
      transport: { plate: "HU ABC 123", trailerPlate: "HU XYZ 987", carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: today },
      borderCrossing: "Borș 2 (A3)",
    };
  }
  return {
    ...empty,
    supplier: { name: "Fliesen Weber GmbH", country: "DE", taxId: null },
    // Planted problem: the plate as written on the CMR, with spaces.
    transport: { plate: "HU ABC 123", carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: today },
    deliveryAddress: "Str. Fabricii 12, Cluj-Napoca",
    document: { number: "0047731", date: today },
    // Planted problem: the CMR weighs less than the invoice.
    totalGrossKg: 1180,
    cmrWeight: { grossTotalKg: 1180, grossRowsKg: [1180], volumeTotalM3: null },
  };
}
