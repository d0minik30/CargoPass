# Lean Canvas: CargoPass

Optional slide **9b** for `docs/PITCH.md`. First version (2026-12-06), built from the pitch text.
Numbers come from `docs/research-numbers.md`; *(proposal)* = boxes the pitch does not cover yet,
still to be agreed by the team.

## On the slide (standard 9-box layout)

```
┌──────────────┬──────────────┬────────────────┬──────────────┬──────────────┐
│ PROBLEM      │ SOLUTION     │ UNIQUE VALUE   │ UNFAIR       │ CUSTOMER     │
│              │              │ PROPOSITION    │ ADVANTAGE    │ SEGMENTS     │
│ Foreign      │ AI reads     │ The supplier's │ We read the  │ Forwarders   │
│ invoice + CMR│ invoice + CMR│ invoice goes   │ foreign      │ RO SMEs      │
│ typed in by  │ → code checks│ in. The UIT    │ invoice; no  │ buying in EU │
│ hand (36 min)│ ANAF rules → │ comes out on   │ other tool   │ Accounting   │
│ Fine: 20,000-│ 1 tap → UIT  │ the driver's   │ does.        │ firms        │
│ 100,000 lei  │ on driver's  │ phone.         │ Invoices stay│              │
│ UIT sent on  │ phone        │                │ on the laptop│              │
│ WhatsApp     ├──────────────┤                ├──────────────┤              │
│              │ KEY METRICS  │                │ CHANNELS     │              │
│              │ Min. invoice │                │ Accountants  │              │
│ Alternatives:│ → UIT (36)   │                │ (1 firm =    │ Early        │
│ SmartBill,   │ Rejections   │                │ many clients)│ adopters:    │
│ Oblio, Saga; │ per 100 UIT  │                │ UNTRR        │ accountants  │
│ SPV + Excel  │ AI accuracy  │                │ Free tier    │ declaring    │
│ + WhatsApp   │ UITs / month │                │ Integrations │ imports      │
├──────────────┴──────────────┴───────┬────────┴──────────────┴──────────────┤
│ COST STRUCTURE                      │ REVENUE STREAMS                      │
│ Little hosting, no AI API bill      │ Free: up to 30 UIT / month           │
│ Keeping up with ANAF rule changes   │ Small: €5 / month, up to 300 UIT     │
│ Company certificate for real filing │ Forwarders / accountants:            │
│ Support and sales to accountants    │ €19 / month per client               │
└─────────────────────────────────────┴──────────────────────────────────────┘
```

## Box by box

**Problem**
- Foreign invoices and CMRs are typed in by hand: a real case took **~36 minutes** from email to UIT.
- One mistake costs a company **20,000 to 100,000 lei**; repeat offences within 12 months also cost 15%, then 50%, then 100% of the undeclared goods' value.
- The UIT reaches the driver over WhatsApp; expired UITs are one of the 3 most fined mistakes.

*Existing alternatives:* SmartBill, Oblio and Saga (automatic for sales; Oblio and Saga declare purchases too, but someone types the foreign invoice in); SPV + Excel + WhatsApp.

**Customer segments**
- Forwarding and transport companies, declaring for clients dozens of times a day.
- Romanian SMEs buying from other EU countries.
- Accounting firms declaring for many clients.

*Early adopters:* accountants who declare imports for their clients (like the one we talked to).

**Unique value proposition**
> The supplier's invoice goes in. The UIT comes out on the driver's phone.

**Solution**
- AI reads the supplier invoice and the CMR (tested in 11 languages).
- Plain code checks every field against ANAF's official XSD and business rules.
- One tap sends it; the UIT with QR and countdown lands on the driver's phone.

**Channels** *(proposal)*
- Accountants as multipliers: one firm brings many clients.
- UNTRR and freight forwarder associations.
- Self-serve free tier (up to 30 UIT / month).
- Later: Saga and SmartBill integrations.

**Revenue streams**
- Free: up to 30 UIT / month.
- Small: €5 / month, up to 300 UIT.
- Forwarders / accountants: €19 / month per client.

**Cost structure** *(proposal, no figures yet)*
- Little hosting and no AI API bill: the model runs locally.
- Keeping up with ANAF schema and rule changes.
- The company certificate and setup for real ANAF filing.
- Support and sales to accountants.

**Key metrics** *(proposal)*
- Minutes from invoice to UIT (baseline: 36).
- ANAF rejections per 100 UITs.
- AI field accuracy (98% today, 649 of 662 fields).
- UITs declared per month; paying clients.

**Unfair advantage**
- We **read** the foreign invoice and CMR; Oblio and Saga declare purchases only after someone types them in.
- Invoices never leave the machine (local model).
- Built on ANAF's own schema and rules.
- Ready to extend to Hungary EKÁER, Poland SENT and EU eFTI (from 9 July 2027).
