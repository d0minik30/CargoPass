# Local AI: LFM3 on a Windows PC

The backend's default AI provider is a model running **on your own PC**:
Liquid AI **LFM3** (`LFM3-1.7B` for text, `LFM3-VL-2B` for photos) served
by LM Studio, Ollama or llama.cpp. All three speak the same
OpenAI-compatible API, so the backend only needs a URL and a model id.

```
phone ──▶ backend (port 3000) ──▶ model server (localhost only) ──▶ LFM3 on the GPU
```

## 1. NVIDIA driver

With an RTX card, install the current **Game Ready** or **Studio** driver
from nvidia.com (or the NVIDIA app) and restart. The model servers bring
their own CUDA runtime; you do not need the CUDA toolkit.

## 2. LM Studio (recommended)

1. Install LM Studio from **lmstudio.ai**.
2. Open the search (magnifier) and search **`LFM3`**.
3. Download only **official LiquidAI uploads** (publisher LiquidAI / `liquid`).
   Ignore re-uploads from unknown accounts.
4. Pick the **GGUF** file with quantisation **`Q4_K_M`**: small, fast and
   accurate enough. Download the text model, and the VL model if you need photos.
5. Open the **Developer** tab, load the model, press **Start server**.
   It listens on `http://localhost:1234`.
6. Leave **"Serve on Local Network" OFF**. Only the backend on the same PC
   calls the model; the phone never does.
7. Copy the model's **identifier** shown in the Developer tab (or in the
   list from `GET /v1/models`, see step 5 below).

`backend/.env`:

```
AI_PROVIDER=openai-compatible
AI_BASE_URL=http://localhost:1234/v1
AI_MODEL=<the identifier LM Studio shows>
```

## 3. Alternatives

### Ollama

Install from **ollama.com**. It listens on `http://localhost:11434` (only on
this PC unless you set `OLLAMA_HOST`; do not). If an official LFM3 model is
in the Ollama library, `ollama pull <name>`; otherwise import the official
GGUF with a `Modelfile` containing `FROM ./<file>.gguf` and
`ollama create lfm3 -f Modelfile`. `ollama list` shows the model id.

```
AI_PROVIDER=openai-compatible
AI_BASE_URL=http://localhost:11434/v1
AI_MODEL=<name from ollama list>
```

### llama.cpp server

Download a Windows CUDA release of llama.cpp from its GitHub releases page,
then:

```powershell
.\llama-server.exe -m C:\models\<lfm3 file>.gguf --host 127.0.0.1 --port 8080 -ngl 99
```

`-ngl 99` puts all layers on the GPU. For photos, also pass the model's
projector file with `--mmproj <file>.gguf`.

```
AI_PROVIDER=openai-compatible
AI_BASE_URL=http://localhost:8080/v1
AI_MODEL=<any name; llama-server serves one model>
```

### Cloud fallbacks

```
# OpenRouter (same provider, plus a key)
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://openrouter.ai/api/v1
AI_MODEL=<model id from openrouter.ai>
AI_API_KEY=<your key>

# Claude
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=<your key>
```

There is no offline mock: Read documents needs one of the two (tests use their own, `backend/tests/mockAi.ts`).

## 4. Test the model server directly

PowerShell, with the model loaded (change the port and model id as needed):

```powershell
$body = @{
  model      = "<model id>"
  messages   = @(@{ role = "user"; content = 'Answer with JSON only: {"ok": true}' })
  max_tokens = 50
} | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri http://localhost:1234/v1/chat/completions -Method Post -ContentType "application/json" -Body $body
```

The answer's `choices[0].message.content` should contain `{"ok": true}`.
List the model ids: `Invoke-RestMethod http://localhost:1234/v1/models`.

## 5. Check the backend sees it

1. Restart `npm run dev` after editing `.env`. The startup log prints the
   provider and model, and warns if the model server is not reachable.
2. `http://localhost:3000/health` shows `"ai":{"provider":...,"model":...}`.
3. Logged in, `GET /ai/health` returns `{ provider, model, reachable }`.
   Easiest ways to call it: the app's **Settings** screen, or
   `npm run ai:smoke` in `backend/` (also measures success rate and speed).

## 6. Safety

- Download models only as **GGUF** or **safetensors**. Never run model files
  in pickle formats (`.bin`, `.pt`, `.pth`, `.ckpt`) from unknown sources:
  loading them can run code.
- Never use `trust_remote_code=True` with repositories you do not trust
  (only relevant if you load models with Python, e.g. in the FineTuner repo).
- Prefer the **official LiquidAI uploads**; check the publisher before downloading.
- The model server must **never be exposed to the venue Wi-Fi**: keep
  "Serve on Local Network" off (LM Studio), keep Ollama on 127.0.0.1, and
  start llama-server with `--host 127.0.0.1`. The backend is the only client.
- Model files are big and are ignored by git (`*.gguf`, `*.safetensors`).

## 6b. Speed (Read documents takes minutes)

Read documents sends every paper and the e-mail to the model at the same time. In LM Studio (model settings
when loading it):
- **GPU Offload: all layers** (slider to max). Layers left on the CPU make it many times slower.
- **Max Concurrent Predictions: 3 or more** (needs a recent LM Studio), so the papers are read together.
- **Context length 30000**, **thinking off** for Qwen. Close games and other GPU apps.
- Check the speed in the Developer log: under ~20 tokens/s the model is partly on the CPU.
- Still too slow on the demo laptop: Ministral 3B is about 3x faster, but less accurate (617/636 vs Qwen's 634/636).

## 7. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Backend refuses to start: `AI_MODEL is required` | Set `AI_MODEL` to the model id LM Studio shows. |
| `AI_UNAVAILABLE` / `reachable: false` | Model server not started, wrong port in `AI_BASE_URL`, or the URL does not end in `/v1`. |
| HTTP 400/404 mentioning the model | **Model id mismatch.** Copy the id exactly from `GET /v1/models`. |
| Server does not support `response_format` / `json_schema` | Nothing to do: the backend retries once **without** it automatically and still checks the JSON. |
| First call very slow or `AI_TIMEOUT` | The model is being loaded into GPU memory. Wait and retry, keep the model loaded, or raise `AI_TIMEOUT_MS`. |
| `AI_OUTPUT_INVALID` sometimes | Small models drift. Shorten the task's system prompt, keep one clear example, lower `AI_TEMPERATURE`, or fine-tune (FineTuner repo). |
| Photos fail | Load a vision model (LFM3-VL) and, for llama.cpp, pass `--mmproj`. |

## Later: same model on the phone

Once the model works well on the PC:

1. **Fine-tune once** on your task data ([FineTuner](https://github.com/d0minik30/FineTuner) repo), so the small model
   follows your prompt reliably.
2. **Export one GGUF** file of the fine-tuned model. Use it in LM Studio
   (PC) and on the phone, so both behave the same.
3. **Run it on the phone with llama.rn** in an **EAS development build**
   (it is a native module, so it does not work in Expo Go). Ship or download
   the GGUF to the app's storage.
4. **Swap the backend in the app**: implement `onDeviceAiBackend` in
   `frontend/src/services/ai.ts` with the same `AiBackend.run(task, input)`
   interface and set `activeBackend` to it. Screens keep calling `runAi`.
   Reuse the same system prompts and validate the JSON on the phone as the
   backend runner does.
