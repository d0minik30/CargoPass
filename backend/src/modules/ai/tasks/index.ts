/**
 * modules/ai/tasks/index.ts
 *
 * What: the registry of AI tasks the API offers.
 * Why:  only tasks listed here can be run; any other id is rejected.
 *
 * Theme day: add a file next to extract.ts / classify.ts and one line below.
 */
import { AppError } from "../../../middleware/errors";
import { classifyTask } from "./classify";
import { extractTask } from "./extract";
import { shipmentExtractTask } from "./shipmentExtract";
import type { AnyAiTask } from "./types";

const TASKS: readonly AnyAiTask[] = [extractTask, classifyTask, shipmentExtractTask];

const BY_ID = new Map(TASKS.map((task) => [task.id, task]));

export function listTasks(): readonly AnyAiTask[] {
  return TASKS;
}

/** Returns the task, or throws 400 UNKNOWN_TASK. */
export function getTask(id: string): AnyAiTask {
  const task = BY_ID.get(id);
  if (!task) throw new AppError(400, "UNKNOWN_TASK", "This AI task does not exist.");
  return task;
}
