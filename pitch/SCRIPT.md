# Pitch script: 5 min talk + 3 min Q&A

Draft, 2026-12-06, for `pitch-white.pptx` (13 slides + slide 14 Lean Canvas as backup).
Two speakers: **A** tells the problem and the business (slides 1-5, 10-13),
**B** tells the product and the tech (slides 6-9). Switch once, at slide 6.
About 130 words a minute; the times below add up to 5:00. Numbers and sources: `docs/research-numbers.md`.

## Slide by slide

**1. Title** · A · 0:15
> "Every truck bringing goods into Romania needs a code from ANAF, called a UIT. We're CargoPass: we read the
> supplier's invoice and put that code on the driver's phone."

**2. 61 million lei in fines** · A · 0:30
> "Getting it wrong is expensive. From 2024 to March 2026, ANAF gave over 3,300 sanctions and warnings and
> 61 million lei in fines for e-Transport. A company pays 20,000 to 100,000 lei per offence, and a repeat
> offence within a year also takes 15, then 50, then 100% of the goods. Over 183 million lei of goods were
> confiscated."

**3. Who needs a UIT** · A · 0:25
> "Goods over 500 kilos or 10,000 lei need one. In March 2025 alone ANAF issued 2.8 million UITs, for over
> 37,000 companies. We estimate about 700,000 a month are for international transport. That's our market."

**4. Typing is the slow part** · A · 0:30
> "The software is cheap. SmartBill's e-Transport starts around 94 euro a year, Oblio's is free. The problem
> is the paper. An accountant showed us a real case: 4 French invoices, 2 UITs, 36 minutes from the e-mail
> to the codes, typed by hand into ANAF's portal, then sent to the driver on WhatsApp."

**5. Purchases are typed by hand** · A · 0:20
> "For sales, billing software builds the declaration from its own invoice. For purchases from abroad,
> someone types the foreign invoice and CMR in. Nobody reads it. That's the part we automate." → *hand over to B*

**6. How it works** · B · 0:35
> "Five steps. The office uploads a photo or PDF of the invoice and the CMR. A small AI model, running on our
> own laptop, fills in the fields in seconds. Our code checks them against ANAF's official schema and rules.
> One person approves, it's sent, and the UIT lands on the driver's phone. The model never sends anything."

**7. Only the flagged fields** · B · 0:20
> "The operator doesn't retype anything. They fix only what's red: here a plate with spaces and a missing
> customs code. Every field links back to the page it came from."

**8. Approval to the driver** · B · 0:20
> "The XML passes ANAF's schema, our ANAF simulator returns a UIT, and the driver sees it with a QR code,
> in Romanian or English, even offline."

**9. 98% read right** · B · 0:35
> "How good is the reading? 649 of 662 fields right, 98%, on 26 documents in 11 languages, five of them real
> invoices, on an ordinary laptop. What it can't read stays empty and is flagged, and the code double-checks
> every number. A bigger model scores 99.7%; switching is one setting." → *hand back to A*

**10. Pricing** · A · 0:20
> "Free up to 30 UITs a month. 5 euro a month up to 300. Forwarders and accounting firms pay 19 euro a month
> per client company, because they declare for many clients."

**11. Roadmap** · A · 0:25
> "Next: real ANAF filing with the company's certificate, invoices straight from e-mail, export to Saga.
> Later the same problem in Hungary and Poland, and the EU's eFTI platform, which authorities must accept
> from July 2027."

**12. Closing** · A · 0:15
> "The supplier's invoice goes in. The UIT comes out on the driver's phone."

**13. Thank you** · A · 0:10
> "Thank you. All our sources are on this slide. Questions?"

**Running late?** Cut slide 8 to one sentence and skip the market estimate on slide 3. Never cut slides 2 or 9.

## Q&A: 3 minutes

Answer in 2-3 sentences, then stop. Business questions → A, tech questions → B.
Slide 14 (Lean Canvas) is the backup for "what's your business model".

**Business (A)**

**"Who would actually pay for this?"**
Forwarders and accounting firms first: they declare for many clients every day, so the minutes add up.
Accountants are also how we'd reach clients, since one firm brings many companies.

**"SmartBill / Oblio already do e-Transport. Why you?"**
They declare from invoices they issued, so sales. For purchases from abroad someone still types the foreign
invoice and CMR in. We read that paper. We could even feed them, which is why export to Saga is on the roadmap.

**"How much time does it really save?"**
Honestly, we haven't measured it yet. The case we saw took 36 minutes by hand; our demo does it in a few
minutes including the review. Measuring that properly is our first metric.

**"How did you get to these prices?"**
They're a proposal. We kept the small tiers at or below what SmartBill's e-Transport costs, and forwarders pay
per client because their volume scales with clients. We haven't tested willingness to pay yet.

**"How big is the market?"**
About 700,000 international UITs a month, our estimate from ANAF's numbers, and 37,000 companies declaring.

**"What's your biggest risk?"**
ANAF changing its rules or schema. That's why the checks are plain code built on ANAF's official schema:
when ANAF changes, we update the rules, not the AI.

**Tech (B)**

**"What if the AI is wrong?"**
It only fills in fields. Code checks schema, business rules, CUI check digits, limits and sums. Unknown stays
empty and red, and a person approves before anything is sent.

**"Is it connected to the real ANAF?"**
Not yet: a simulator built on ANAF's schema and rules. Real filing needs the company's qualified certificate.
That's the next step.

**"Is the 98% real, or tuned to your test set?"**
Fair point: we tuned the prompt and the code on those documents. Five of them are real invoices. The next step
is a fresh test set we haven't seen.

**"Why a local model?"**
The invoices stay on the company's machine. No API costs, and it runs on an office laptop.

**"What about GDPR / data?"**
The model runs locally, so documents don't go to a cloud AI. Every action is in an audit log.

**"What did you build in the hackathon?"**
The whole path: office web app, driver Android app, backend with ANAF's checks, the ANAF simulator, and the
reading with the local model, with over 300 automated tests.

**Don't know?** "We haven't checked that yet, but here's how we'd find out..." Don't make up numbers.
