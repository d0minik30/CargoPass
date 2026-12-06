# The AI in e-Transport Copilot: what it does, how we measured it, which model we chose

One place for the jury and the team: how we use the AI, every accuracy run we logged, what
improved the results and why we run **Ministral 3B** rather than Qwen 3.5 9B.
Sources: [backend/eval/extract/RESULTS.md](../backend/eval/extract/RESULTS.md), [PROGRESS.md](PROGRESS.md)
(Roby's and Dominik's sections), [LOCAL-AI.md](LOCAL-AI.md), the screenshot in
[benchmark/photos/](../benchmark/photos/).

## 1. What the AI does, and what it does not

- **The AI reads; the code decides.** The model's only job is to turn papers into JSON: supplier
  invoices (photo or PDF), CMR notes and the carrier's transport e-mail. That gives us supplier, goods
  lines, NC codes, weights, values, plates, carrier and border crossing.
- **Everything after that is plain code with tests.** That covers the declaration rule (500 kg /
  10,000 lei), grouping lines into ANAF rows, BNR currency conversion, CUI check digits, VAT number
  formats per country, the ANAF XSD and business rules, and the XML itself.
- **Code also checks and fills in after the model.** It fills a field the model left empty when the
  document text states it once and plainly (total weight in 12 languages, supplier VAT number, plates,
  the CMR number). It flags a supplier that equals the Romanian buyer. It compares the invoice total
  with the sum of its lines. Every fill shows on the Review screen as a note the operator checks.
- **It runs locally.** The model runs in LM Studio on the laptop (`AI_PROVIDER=openai-compatible`), so
  no invoice leaves the machine and there is no per-call API cost. Swapping the model is one line in
  `backend/.env` (`AI_MODEL`).

## 2. How we measure it

`npm run ai:accuracy` (in `backend/`) sends each sample document through the same path as the app
(model, then the code fills and checks) and compares every field with a hand-written answer key:
[backend/eval/extract/cases.json](../backend/eval/extract/cases.json) and `real/cases.json`. Each field
counts as **right**, **empty** (the app leaves it for the operator to fill) or **wrong** (a wrong value,
which is the dangerous kind). The harness exits with an error when anything is wrong.

The test set grew during the hackathon. It now holds **26 documents, 662 checks**:

| Set | Documents | What it tests |
|---|---|---|
| Demo set | German invoice photo, CMR photo, French PDF invoice, Romanian e-mail | Photos, NC keys with a legend, a freight line, currency in lei |
| Mock invoices M26-301…304 | 4 PDFs | Unpriced services, totals on page 2, refurbished items |
| Multilingual ML-*-401…410 | 10 PDFs in HU, RO, DE, IT, PL, ES, NL, PT, SE, CZ | All 18 ANAF quantity units; same NC code with different units |
| Real case (Robi's) | 4 real invoices + the real transport e-mail | Real layouts, checked against the two notifications filed with ANAF |
| Case 02 | Invoice, CMR, e-mail | A later test case |

`npm run ai:accuracy -- --real` runs only the real papers, and `-- --case "<name>"` runs one sample.

## 3. History: every logged run

All runs were on 5–6 December 2026 on a laptop GPU. Scores before 21:00 on 5 Dec count the model
alone. From then on they count what the app delivers (model + code fills).

| When | Model | Test set | Score | What we learned or changed next |
|---|---|---|---|---|
| 5 Dec 15:37 | Ministral 3B | 4 demo docs | 59/69 (86%) | Baseline, untuned prompt. Misses: currency "LEI" instead of RON, the NC legend copied into each line, a quantity of 1 instead of 40 |
| 5 Dec ~15:50 | Ministral 3B | same, 3 repeats | 59, 60, 59 /69 | A local model varies slightly from run to run |
| 5 Dec 16:42 | Ministral 3B | same | 60/69 | Prompt: read the amount heading, lei means RON. Invoice photo 21/22 |
| 5 Dec ~17:30 | Ministral 3B | 4 real invoices + e-mail | 117/156 → **148/156** | Compared 3 prompt versions (219, 214, 220 of 228 on all 9 docs) and kept the best |
| 5 Dec ~17:30 | Ministral 3B | same | 148 → 149/156 | Prompt tells the buyer (declarant) apart from the seller (partner) |
| 5 Dec 17:48 | Ministral 3B | 4 new mock invoices | 132/148 (89%) | Harder samples: VAT number with an "Intracom" label, full code where the key was expected |
| 5 Dec | Ministral 3B | real invoices | 141 → 145 → **148/148** | Code drops unpriced service lines when the priced lines match the EX WORKS total |
| 5 Dec 18:02 | Ministral 3B | 10 multilingual invoices | 244/260 (94%), **0 wrong** | Only empty fields: gross weight, supplier VAT, 3 NC codes |
| 5 Dec 19:30 | Qwen 3.5 9B | 9 docs | 146/163 (90%) | First Qwen run. Supplier read as the Romanian buyer on 3 real invoices. Fixes: a `buyer` field, a VAT number format check, general-terms pages not sent |
| 5 Dec 21:00 | Ministral 3B | 23 docs | 617/636 (97%) | Gaps: empty weights, VAT numbers, e-mail plates. Fix: code fills them from the text (`textFallbacks.ts`) |
| 5 Dec 21:30 | Qwen 3.5 9B | 23 docs | 626/636 (98%) | Fix: code takes the foreign VAT number and company when the supplier was read as the Romanian buyer |
| **5 Dec, final** | **Qwen 3.5 9B** | **23 docs** | **634/636 (99.7%), 0 wrong** | Best result (screenshot in `benchmark/photos/`). Only 2 Swedish units were left empty |
| 6 Dec | Ministral 3B | demo photos with OCR | 35/35 | Photo OCR (Roby's) wired in. It fills NC codes and weights the model misses |
| **6 Dec** | **Ministral 3B** | **26 docs** | **649/662 (98%)**, 7 empty, 6 wrong | Latest full run (650/662 in an earlier run). With CUI written with or without "RO" scored as right: 651/662 |

### What improved the results most

1. **Prompt tuning on real layouts:** the real invoices went from 117 to 148 of 156, with the same model.
2. **Code around the model:** filling empty fields from the PDF text, checking VAT formats, fixing a
   supplier read as the buyer, dropping unpriced lines and leaving out terms pages. This took
   Ministral from 617 to 649+ correct, and it works the same with any model.
3. **Less asked of the model:** Romanian goods names now come from the NC code and the sizes on the
   invoice, not from the model. Ministral called ball bearings "Rulote de roluri", so we removed the
   name from the prompt.
4. **A bigger, harder test set:** we went from 69 checks to 662, in 11 languages, with 5 real papers.
   Each new set found misses that we then fixed.

## 4. Qwen 3.5 9B vs Ministral 3B

| | Ministral 3B (Q4_K_M) | Qwen 3.5 9B (Q4_K_M) |
|---|---|---|
| Parameters | 3 billion | 9 billion (3x) |
| Model files on disk (weights + vision part) | **3.0 GB** | 6.5 GB |
| Time per document | **about 3–12 s** | 21–74 s (28 s on average, 23 docs in 10.7 min) |
| Speed | **about 3x faster** | baseline |
| Best full run | 649/662 (98%), 6 wrong | 634/636 (99.7%), 0 wrong |
| Same 23 docs, same code (5 Dec 21:00 / 21:30) | 617/636 (97%) | 626/636 (98%) |
| Reads photos (vision) | yes | yes |
| Runs locally, no API cost | yes | yes |

Sizes are the GGUF files in LM Studio. The times come from `RESULTS.md` (Ministral) and the
`benchmark/photos/` screenshot (Qwen).

## 5. Why we chose Ministral 3B

- **Faster.** Read documents sends the invoice, the CMR and the e-mail together. With Qwen that took
  about a minute and a 2-page invoice alone took 74 s. We had to raise the app's wait from 60 s to
  10 minutes. With Ministral the operator waits seconds. "Zero-friction" means seconds.
- **Smaller.** 3 GB of model files instead of 6.5 GB. It fits an ordinary office laptop GPU next to
  everything else, and it stays fast with all layers on the GPU.
- **Cheaper to run.** Both are free and local, but Ministral needs less hardware: no gaming-class GPU
  per office. Local means no per-document API bill, and the invoices stay on the company's machine
  (GDPR).
- **The results are close.** 98% vs 99.7%, a gap of under 2 percentage points. On the same 23
  documents with the same code, Ministral was 1.5 points behind (97% vs 98%).
- **The gap matters less than it looks.** The model never declares anything: code checks every value,
  and an empty field is shown in red for the operator. Most of our gains came from that code, and it
  helps both models equally. Swapping back to Qwen is one `.env` line if a customer has a bigger GPU.

### The honest caveats (say them before the jury asks)

- **Ministral is less careful.** In its latest run 6 of 662 values were wrong, not just empty; Qwen's
  best run had 0 wrong. The known ones:
  - real invoice 26118459 makes 3 declaration rows instead of 1;
  - ML-IT-404 gets a gross weight that is not on the invoice;
  - the real e-mail puts both plates in one field;
  - two were only the carrier CUI written with or without "RO", which the scoring now accepts.

  These are with Roby (HANDOFFS).
- **We tuned on the test documents.** The prompt and code were adjusted on these same documents, so
  98–99.7% is the score on the tuning set. A new supplier layout may score lower. That is why the
  Review screen exists.
- **The pitch now quotes Ministral.** [PITCH.md](PITCH.md) gives Ministral 3B, 649/662 (98%), with Qwen's
  99.7% as the high-accuracy option. The slides are not in the repo, so update them by hand to match.
- **No logged hour-one comparison.** [PROJECT.md](PROJECT.md) planned to test small vision models on
  hour one. The template's LFM3 was set aside because it does not list Romanian. There is no logged
  accuracy run of LFM3 or the 2B models.

## 6. Re-run it yourself

```powershell
cd backend
npm run ai:accuracy            # all samples, model set in backend/.env (AI_MODEL)
npm run ai:accuracy -- --real  # only the real papers
```

To compare models, change `AI_MODEL` in `backend/.env` (`mistralai/ministral-3-3b` or
`qwen/qwen3.5-9b`), load that model in LM Studio (all layers on the GPU, context 30000, thinking off
for Qwen) and run the same command.
