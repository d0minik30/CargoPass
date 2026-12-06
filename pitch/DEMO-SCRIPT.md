# Technical demo script: 3 min demo + 2 min Q&A

Draft, 2026-12-06. Two people: **A** drives the office laptop and does most of the talking,
**B** holds the driver's phone and speaks on the phone steps. Click path and fixes: `docs/REHEARSAL.md`.
Papers: `docs/etransport/test-cases/02-de-invoice-cmr/` (invoice.pdf, cmr.png, email.txt, fictitious).

**Before you start:** empty database, LM Studio loaded, `/health` answers from the phone, files on the
desktop, backup video ready, phone logged out. If anything is red here, start with the video.

## The 3 minutes

| Time | Who | Do | Say |
|---|---|---|---|
| 0:00 | A | Office Inbox, all zeros | "A German supplier is sending tiles to a company in Cluj. Before the truck crosses into Romania, ANAF wants a UIT code. Let's get one, starting from an empty app." |
| 0:15 | A | Drivers → `Kovács István` → **Add driver** | "First the office adds the driver. He gets a one-time login code, shown only once." |
| 0:25 | B | Phone: type the code → **Log in**; A: **Done, I gave it** | B: "On the phone the driver types the code. No passwords, and the phone never sees other drivers' names." |
| 0:40 | A | **New shipment** → invoice.pdf, cmr.png, paste email.txt → **Save e-mail** | "The office gets three things: the supplier's invoice, the CMR, and the haulier's e-mail. We just drop them in." |
| 0:55 | A | **Read documents** | "Now a small AI model reads them, Ministral 3B, **running on this laptop**: no cloud, the invoices never leave the machine." |
| ~1:00 | A | *(while it reads)* | "Important: the AI only fills in fields. It never sends anything. Our own code checks every value against ANAF's official schema and rules, and a person approves." |
| 1:20 | A | Review: point at the top line, the plate, the 2 rows, the border | "UIT required: 640 kg is over the 500 kg limit. The plate came from the CMR, cleaned up. Three invoice lines grouped into two rows by customs code. The border crossing, Borș 2, came from the e-mail." |
| 1:40 | A | Type gross weights **55.84** and **584.16** | "These two are red on purpose: the invoice only prints a 640 kg total. The code does not guess how to split it, so it asks. Typed, now green." |
| 2:00 | A | Driver **Kovács István** → **Approve declaration** | "Approve. The XML is valid against ANAF's schema version 2." |
| 2:10 | A | **Send to ANAF** | "We send it to our ANAF simulator, built on ANAF's own rules and answers. A few seconds, and the UIT is back." |
| 2:20 | B | Phone, no tap: trip shows UIT + QR | B: "And without touching anything, the code is on the driver's phone, with a QR for the police check and its validity: from the transport date, 7 December, for 15 days." |
| 2:35 | B | Open trip → **Delivered** → **Yes, delivered** | B: "At the destination the driver taps Delivered." |
| 2:45 | A | Inbox → **Confirm delivery** → **Confirm full delivery**, scroll to audit log | "The office closes the trip. And every step is in the audit log: what the AI read, what we changed, who approved, who sent." |
| 2:55 | A | | "From a German invoice to the driver's phone in under three minutes." |

**If it goes wrong** (full table in `REHEARSAL.md` §3):
- Reading takes long: keep talking about the checks; past ~1:30 of waiting, switch to the backup video.
- Lei values red (no BNR): **Convert from EUR**; else type **5796.90** and **5573.16**.
- Phone does not update: go back and reopen the trip.
- Running late: skip the Delivered / Confirm steps (2:35–2:55) and end on the UIT on the phone.

## Q&A: 2 minutes, short answers

**"What if the AI reads something wrong?"**
It only fills in fields. Our code checks every number: the schema, ANAF's business rules, the CUI check digit,
the 500 kg / 10,000 lei limits, the sums against the invoice total. What it can't read stays empty and red.
Nothing goes to ANAF until a person approves.

**"How accurate is it?"**
98%: 649 of 662 fields right on 26 documents in 11 languages, 5 of them real invoices, Ministral 3B on a
laptop. The bigger Qwen 3.5 9B got 99.7% but is 3x slower; switching is one setting.

**"Is this connected to the real ANAF?"**
Not yet. It runs against our simulator, which uses ANAF's official XSD and rules and answers the same way.
Real filing needs the company's qualified digital certificate; that's our next step.

**"Why run the AI locally instead of a cloud API?"**
Invoices are business data, so they stay on the machine. No API bill, and it runs on an ordinary office laptop.

**"Why did you have to type the weights?"**
The invoice only gives a total gross weight. Splitting it across rows would be a guess, and a wrong weight
on an ANAF declaration is a fine. So the code asks.

**"Can it handle several invoices or delivery addresses?"**
Yes, several invoices per shipment and several invoices in one PDF. We matched a real trip with two
delivery addresses against what ANAF actually issued.

**"What if the truck changes on the road?"**
The driver reports it in the app, the office accepts it, and the new plate becomes the driver's plate.

**"What is it built with?"**
One Expo / React Native app: the office runs it on the web, the driver on Android. A TypeScript backend with
SQLite, zod validation on every route, and over 300 automated tests. The model runs in LM Studio.

**"What about the exchange rate?"**
Values in euro are converted to lei with the BNR rate, because ANAF wants lei.

**Don't know the answer?** "Good question, we haven't tested that yet." Don't guess.
