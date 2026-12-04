# Past PoliHack AppDev winners: what they built, what stood out, what we take

Researched on 4 December 2026, the first day of PoliHack v.20. **Our theme:** "Zero-Friction Living - Smart Tools for Everyday Problems".

**How much is confirmed:** the organisers publish the winners' names but no descriptions of their projects. What we know about each project comes from the team's own GitHub or LinkedIn pages, and no source says *why* a team won. The "what stood out" points below are our reading of what each project shows, not quotes from the jury.

## Winners by edition

| Edition | AppDev theme | Placings | Source |
|---|---|---|---|
| v.19, April 2026 | Apps that encourage AI adoption (BMW TechWorks track: AI in engineering) | 1st GeekChic (prize: an 8-month BMW TechWorks internship), 2nd NoAiUsed, 3rd Barbie and the Three Musketeers, 4th AgentArchitect | [Official past editions page](https://polihack.osut.org/past-editions-2); the internship detail comes from a LinkedIn snippet only |
| v.18, December 2025 | Experiencing the World Without Overwhelming It | Not published anywhere we could reach | - |
| v.17, April 2025 | Not found | 1st Gene Explorer | [GitHub README](https://github.com/antonia-04/Gene-Explorer-PoliHack-V17) |
| v.14 (edition number estimated), December 2023 | Revolutionizing Education in the Digital Era: EdTech | 1st StudJob (student jobs) | Event page |
| December 2022 | Innovating the current world state through leading-edge & smart technologies | Jury comment: sustainability was the most crowded space, then healthcare | Tapptitude blog |

A note on LearnLoop: there is a "LearnLoop" AI learning platform listed at [DigiEduHack 2025](https://digieduhack.com/solutions/learnloop-ai-enhanced-interactive-learning-platform) (a solo developer; chat, quizzes and resources). A LearnLoop prompt coach also claims a 2nd place, but we could not tie it to PoliHack. **Don't quote it in the pitch.**

## 1. Gene Explorer (1st place, AppDev, v.17): the best-documented winner

**What it is:** a responsive web app for researchers that explores links between human genes and drugs, aimed at drug repurposing (finding new uses for existing drugs). Built by a team of five 2nd- and 3rd-year students. Source: [GitHub README](https://github.com/antonia-04/Gene-Explorer-PoliHack-V17).

**What it had:**
- Gene search, a "drug repurposing engine", gene detail panels and drug insights (usage, interaction score).
- **An interactive 3D gene–drug graph** (ForceGraph3D).
- **Live public data:** KEGG REST, DGIdb GraphQL, the FDA API and NCBI.
- **A local AI chatbot ("Shifty"):** BioGPT as a GGUF file **running in LM Studio at localhost:1234**, the same setup we use.
- Stack: React, Vite, Node/Express with proxy servers, Jest tests.
- A README with 5 screenshots of the app's flow, a demo video and a presentation folder.

**What stood out:**
- Real data instead of fake data: every screen shows live records from official sources.
- One "wow" visual (the 3D graph) that people remember after the demo.
- A local model that is narrow and fits the domain (BioGPT for biology), not a generic chatbot.
- A finished package: screenshots, video, slides and tests.

**What we take:**
- **Use real Romanian data.** For example: public holidays, ANAF and local tax deadlines, STB/CTP Cluj public transport, utility providers, the RCA (car insurance) and ITP (vehicle inspection) rules, and official templates from data.gov.ro. A demo with real local data beats a demo with "Lorem ipsum".
- **One signature screen** that judges remember: for example a timeline of "everything due this month", or a before/after view of a scanned letter turned into actions.
- **Our local AI story is the same as theirs, plus fine-tuning:** a local LFM3 for a narrow job, with before and after numbers from FineTuner. That is one step beyond what the 1st-place team showed.
- **Package it:** README with screenshots, a backup video (Krisztian) and slides in the repo before judging.

## 2. AgentArchitect (4th place, AppDev, v.19)

**What it is:** a desktop platform that packages AI into structured "agents" for civil engineering. Each agent has defined inputs, outputs, constraints and calculation tools. Three agents check compliance with **P118 (the Romanian fire-safety regulation)**: Egress Validator, Evacuation Diagnoser and Exit Placement Advisor. A fourth agent reads floor plans. An "Agent Builder" lets engineers create agents for other domains. Team: The Bity Ministry of Vibes & Prayers. Sources: team members' LinkedIn posts ([1](https://ro.linkedin.com/in/ionescu-e-a89241333), [2](https://ro.linkedin.com/in/ioana-ruxandra-banu), [3](https://ro.linkedin.com/in/mihai-simu-58515a58)); these are self-reported.

**What stood out:**
- **A real Romanian regulation** as the domain: specific, checkable and useful to professionals.
- **The AI is constrained:** strict inputs and outputs, and tools that *calculate* (distances, counts) instead of letting the model guess.
- It fit the sponsor's track (AI in engineering) exactly.

**What we take:**
- **This is exactly our backend pattern:** each AI task has a fixed JSON format (`backend/src/modules/ai/tasks/`), and the answer is validated and checked by code. Say it in the pitch: "the model extracts, our code decides".
- **Anchor the app in one real Romanian rule set** (for example tax deadlines, RCA and ITP validity, or the documents needed for an ID card), so that the app's answers can be checked by the jury.
- **Show the limits:** when information is missing, the app says "missing" (`null`) instead of inventing it. Judges trust an app more when they see it refuse to guess.

## 3. GeekChic (1st place, AppDev, v.19)

**Found:** the name and the placing on the [official past editions page](https://polihack.osut.org/past-editions-2), and (from a LinkedIn snippet) that the prize was an 8-month BMW TechWorks internship. **Not found:** what the app did. A search for the team and BMW TechWorks gave nothing ([search results](https://www.munich-startup.de/en/38650/bmw-siemens-ai-hackathon/) were all about other BMW events).

**What we take:**
- The sponsor decides much of the judging. In v.19 the AppDev winner fit BMW TechWorks' "AI in engineering" track, and the prize came from that sponsor.
- **To do at check-in:** ask who sponsors and judges AppDev this year and what they care about, and ask who won AppDev at v.18. Then fit the pitch to that sponsor.

## 4. NoAiUsed (2nd, v.19), Barbie and the Three Musketeers (3rd, v.19), StudJob (1st, ~v.14)

No project details found: no repository, article or post. The only lesson we can draw from StudJob is the theme fit. EdTech theme → student jobs app: a problem every judge recognises at once.

**What we take:** pick a problem that judges have had themselves. "Zero-friction living" fits everyday admin that everyone hates: paperwork, deadlines, bills and official letters.

## 5. One more data point: a 5th place in another event

[aexiaadammm/polihack](https://github.com/aexiaadammm/polihack) ("proiect appdev polihack 2026") is an "AI Multi-Agent Workflow Orchestrator". It detects repetitive AI workflows and generates an orchestrator agent for them. Its README says the original project won 5th place in "a technology innovation competition" but does not name PoliHack. It has no screenshots, demo or real data. **Lesson:** an abstract AI idea without a demo or real data lands lower than concrete, visible apps like Gene Explorer.

## Summary: the winning pattern we copy

| What the winners did | How HouseOfHalTech does it |
|---|---|
| A narrow, real problem (drug repurposing, P118 fire safety, student jobs) | One everyday problem that judges have had themselves, in Romania |
| Real data from official sources | Real Romanian public data and rules, not invented examples |
| Constrained AI with defined inputs and outputs | Our JSON tasks + validation + code checks; `null` instead of guessing |
| A local model in LM Studio (Gene Explorer) | Local LFM3, fine-tuned for one job, with a before/after number |
| One memorable visual | One signature screen, planned in Figma by Aron first |
| A finished package: screenshots, video, slides, tests | README with screenshots, backup video, slides and backend tests ready before judging |
| Fit to the sponsor's track | Ask at check-in who judges AppDev and fit the pitch to them |

## Still to find out (at the event)

- Who won AppDev at v.18 and what they built.
- Which company sponsors and judges AppDev at v.20 and what its prize is.
- What GeekChic built (ask the organisers or the mentors).
