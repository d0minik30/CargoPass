/**
 * web/logic/pages.ts
 *
 * What: when the operator may remove a stored page.
 * Why:  the backend answers 409 WRONG_STATUS outside draft / needs_review; the screens hide the control instead.
 */
import type { ShipmentStatus } from "../../types";

export const canRemovePages = (status: ShipmentStatus): boolean => status === "draft" || status === "needs_review";
