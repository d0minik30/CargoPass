# Document reading must not give up at 60 s

Approved by Krisztian, 5 Dec.

**Why:** the local model needs 21–74 s per document, and the backend reads documents one after another. With the browser giving up at 60 s, the demo would show an error even though the reading succeeds.

**Approaches:**
- Raise only the web timeout. Rejected: the driver upload and the backend's per-call limit time out the same way.
- Use one longer limit for every call that waits on the model, and raise the backend limit below it. **Picked.**

**Design:**
- `frontend/src/services/apiClient.ts`: export `MODEL_READ_TIMEOUT_MS = 180_000`. A timeout becomes `ApiError(0, "TIMEOUT", …)` with the message "The reading is taking long. Refresh in a minute, it may already be done." Status stays 0, so the offline handling built on `isNetworkError` still works.
- `web/services/shipments.ts` `readDocuments` and `app/services/driver.ts` `sendTripPhoto` use that constant.
- Backend: the `AI_TIMEOUT_MS` default goes from 60 000 to 120 000 (`env.ts`, `.env.example`, and the shared-backend doc, which said 300 000). The browser's 180 s stays above it.

**Not covered:** a model answer that fails validation is retried once, so in the worst case one document can take 2 × 120 s.
