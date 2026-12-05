# Pitch: [app name]

Slide-by-slide text. Numbers come from `docs/research-numbers.md`; *(estimate)* = our own arithmetic.
Placeholders: `[app name]`, `[accuracy]`.

---

**1. Title**
> **[app name]: from foreign invoice to UIT on the driver's phone.**
> Team HouseOfHalTech · PoliHack v20 · Zero-Friction Living

## The problem

**2. Every truck needs a code**
- Every truck carrying goods into or across Romania needs a **UIT code** from ANAF's e-Transport system.
- **2.82 million UIT codes in a single month** (March 2025).
- **37,011 companies** declared that month, 78% of them for international transport.
- About **700,000 international UITs a month**. *(estimate from ANAF's numbers)*

**3. One mistake costs at least 20,000 lei**

| | Sanctions | Fines |
|---|---|---|
| 2024 (from July) | 1,607 | 24.9M lei |
| 2025 | 1,266 | 26.2M lei |
| Q1 2026 | 484 | ~10M lei |

- The minimum fine is **20,000 lei**, and almost every fine is at or near it. From the 2nd offence they also confiscate 15%, then 50%, then 100% of the goods.
- **3 mistakes make ~80% of the fines:** undeclared transport, expired UIT, goods declared as transit but unloaded in Romania.
- 2026 is running faster: Q1 alone would mean about 40M lei for the year. *(estimate)*

**4. The software is cheap; the work is not**
- SmartBill with e-Transport costs about €94 a year, and Oblio's e-Transport is free.
- But no tool reads the **foreign** invoice and CMR. A person retypes them into SPV, then sends the UIT to the driver on WhatsApp.
- **A real case** (from an accountant we talked to): 4 French invoices → split by delivery address → 2 UITs. About **36 minutes** from email to UIT, with Excel and an AI helper, and still retyped by hand into SPV.
- UNTRR, the hauliers' association: **15-60 minutes lost per rejected or late UIT**.

**5. The gap**
> SmartBill, Oblio and Saga declare what you **sell**, from their own invoice.
> Nobody reads what you **buy**: foreign paper that arrives before anything is in the accounting software.

## The app

**6. In one sentence**
> The invoice arrives, AI reads it, our code checks it against ANAF's own rules, one tap sends it, and the **UIT lands on the driver's phone**.

```
Invoice + CMR  →  AI reads  →  ANAF rules check  →  Approve  →  ANAF  →  UIT  →  Driver's phone
   (photo)        (fields)     (red = fix it)       (1 tap)            (QR, countdown)
```

**7. Live demo**
1. **Office:** photo of a German invoice and CMR → the shipment fills itself in.
2. **Review:** only the doubtful fields are red. Every field shows which paper it came from.
3. **Checks:** "Is a declaration needed?" (500 kg / 10,000 lei) plus ANAF's official XSD and business rules.
4. **Send to ANAF:** the UIT arrives within seconds. *(ANAF simulator with ANAF's own rules and responses.)*
5. **Driver's phone:** large UIT, QR code, "15 days left". Works **offline**, reminds the driver before expiry, and has **Truck changed** and **Delivered** buttons.

**8. Why you can trust it: the AI reads, the code decides**
- AI reading accuracy: **[accuracy] on our test documents**, and we keep improving it.
- The AI never declares. **Plain code checks every field** against ANAF's official schema and rules, the CUI check digit, the weight and value limits, and the sums.
- If something is missing or does not match (e.g. invoice total vs. lines), it **says so instead of guessing**.
- Audit log: what the AI read, who changed what, who approved.

**9. Who it is for, and what it costs**
- **Forwarding and transport companies**, who declare for clients dozens of times a day.
- **Romanian SMEs** buying from other EU countries.
- **Accounting firms**, who declare for many clients.

| Free | Small | Forwarders / accountants |
|---|---|---|
| up to 30 UIT/month | €5/month, up to 300 UIT | €19/month per client |

*Value:* minutes of clerk time saved on every UIT. *(We still have to measure it exactly.)*

**10. Roadmap**
- **Now:** invoice → checked XML → ANAF simulator → UIT → driver.
- **Next:** real ANAF filing with the company certificate, email inbox capture, Saga export.
- **Then:** multi-client mode for forwarders and accountants, GPS hand-off.
- **Later:** Hungary EKÁER, Poland SENT, and the EU **eFTI** platform (authorities must accept digital freight data from **9 July 2027**).

**11. Closing**
> **SmartBill declares what you sell. We declare what you buy, from the German invoice to the driver's phone.**
