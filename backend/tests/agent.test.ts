/**
 * tests/agent.test.ts
 * Proves the agent end to end with AI_PROVIDER=mock: login required, the
 * scripted run splits a cost exactly, a data-changing tool is queued (not
 * run) until approved, approval is one-use and owner-only, rejection works.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { splitByWeight } from "../src/modules/agent/tools";
import { USER_A, USER_B, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let a: Session;
let b: Session;

beforeAll(async () => {
  server = await createTestServer();
  a = await server.login(USER_A);
  b = await server.login(USER_B);
});
afterAll(async () => {
  await server.close();
});

const startRun = (session: Session) =>
  server.app.inject({ method: "POST", url: "/agent/run", headers: session.auth, payload: { goal: "Split the water invoice", documentText: "Total 300 RON" } });
const act = (session: Session, runId: string, actionId: string, decision: "approve" | "reject") =>
  server.app.inject({ method: "POST", url: `/agent/runs/${runId}/actions/${actionId}`, headers: session.auth, payload: { decision } });
const itemCount = async (session: Session) => (await server.app.inject({ method: "GET", url: "/items", headers: session.auth })).json().items.length;

describe("splitByWeight", () => {
  it("always adds up to the total, to the cent", () => {
    const parts = splitByWeight(100, [{ name: "x", weight: 1 }, { name: "y", weight: 1 }, { name: "z", weight: 1 }]);
    expect(parts.map((p) => p.amount)).toEqual([33.34, 33.33, 33.33]);
    expect(splitByWeight(300, [{ name: "a", weight: 2 }, { name: "b", weight: 1 }]).map((p) => p.amount)).toEqual([200, 100]);
  });
});

describe("agent routes", () => {
  it("require login", async () => {
    expect((await server.app.inject({ method: "GET", url: "/agent/tools" })).statusCode).toBe(401);
    expect((await server.app.inject({ method: "POST", url: "/agent/run", payload: { goal: "abc" } })).statusCode).toBe(401);
  });

  it("lists tools and marks the ones that need approval", async () => {
    const tools = (await server.app.inject({ method: "GET", url: "/agent/tools", headers: a.auth })).json().tools;
    expect(tools).toContainEqual(expect.objectContaining({ name: "create_record", needsApproval: true }));
    expect(tools).toContainEqual(expect.objectContaining({ name: "split_cost", needsApproval: false }));
  });

  it("runs read-only tools, but queues data changes until approved", async () => {
    const before = await itemCount(a);
    const run = (await startRun(a)).json();

    expect(run.status).toBe("needs_approval");
    expect(run.steps[0].observation.parts).toEqual([{ name: "Ap. 1", amount: 200 }, { name: "Ap. 2", amount: 100 }]);
    expect(run.pending).toHaveLength(1);
    expect(await itemCount(a)).toBe(before); // nothing saved yet

    const actionId = run.pending[0].id;
    expect((await act(b, run.runId, actionId, "approve")).statusCode).toBe(404); // not B's run
    const approved = await act(a, run.runId, actionId, "approve");
    expect(approved.statusCode).toBe(200);
    expect(approved.json().result.data.createdBy).toBe("agent");
    expect(await itemCount(a)).toBe(before + 1);

    expect((await act(a, run.runId, actionId, "approve")).statusCode).toBe(404); // one use only
  });

  it("rejecting an action saves nothing", async () => {
    const before = await itemCount(a);
    const run = (await startRun(a)).json();
    const rejected = await act(a, run.runId, run.pending[0].id, "reject");
    expect(rejected.json().status).toBe("rejected");
    expect(await itemCount(a)).toBe(before);
  });

  it("validates the body", async () => {
    const response = await server.app.inject({ method: "POST", url: "/agent/run", headers: a.auth, payload: { goal: "x", extra: 1 } });
    expect(response.statusCode).toBe(400);
  });
});
