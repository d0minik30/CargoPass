# Pitch: CargoPass

Slide-by-slide text. Numbers come from `docs/research-numbers.md`; *(estimate)* = our own arithmetic.
App name: CargoPass.

---

**1. Title**
> **CargoPass: from foreign invoice to UIT on the driver's phone.**
> Team HouseOfHalTech · PoliHack v20 · Zero-Friction Living

## The problem

**2. Goods from abroad need a code**
- Goods trucked into Romania from abroad need a **UIT code** from ANAF's e-Transport system when they weigh over 500 kg or are worth over 10,000 lei.
- **2.82 million UIT codes in a single month** (March 2025).
- **37,011 companies** declared that month, 78% of them for international transport.
- About **700,000 international UITs a month**. *(estimate from ANAF's numbers)*

**3. One mistake costs at least 20,000 lei**

| | Sanctions | Fines |
|---|---|---|
| 2024 | 1,607 | 24.9M lei |
| 2025 | 1,266 | 26.2M lei |
| Q1 2026 | 484 | ~10M lei |

- A company pays **20,000 to 100,000 lei** per offence (OUG 41/2022 art. 13^1). Since OUG 129/2024 (21 Nov 2024), repeat offences within 12 months also cost 15%, then 50%, then 100% of the undeclared goods' value; the first offence has no confiscation.
- Counts include warnings, and the 2024 confiscations are given only as "over 180M lei", so the total is **over 183M lei**.
- **3 mistakes make ~80% of the fines:** undeclared transport, expired UIT, goods declared as transit but unloaded in Romania.
- 2026 is running faster: Q1 alone would mean about 40M lei for the year. *(estimate)*

**4. The software is cheap; the work is not**
- SmartBill's cheapest plan with e-Transport starts at about €94 a year + VAT, and Oblio's e-Transport is free.
- Oblio and Saga can declare purchases too, but no tool reads the **foreign** invoice and CMR: a person types them in, then sends the UIT to the driver on WhatsApp.
- **A real case** (from an accountant we talked to): 4 French invoices → split by delivery address → 2 UITs. About **36 minutes** from email to UIT, with Excel and an AI helper, and still retyped by hand into SPV.

**5. The gap**
> For sales, SmartBill, Oblio and Saga build the declaration from the invoice the company issued.
> For purchases, Oblio and Saga let you declare too, but someone types the foreign invoice and CMR in. None of them reads it.

## The app

**6. In one sentence**
> The invoice arrives, AI reads it, our code checks it against ANAF's own rules, one tap sends it, and the **UIT lands on the driver's phone**.

```
Invoice + CMR  →  AI reads  →  ANAF rules check  →  Approve  →  ANAF  →  UIT  →  Driver's phone
   (photo)        (fields)     (red = fix it)       (1 tap)            (QR, countdown)
```

**7. Live demo** (starts from an empty app: no demo data)
1. **Office:** add a driver.
2. **New shipment:** upload the supplier invoice and the CMR, paste the transport e-mail.
3. **Read documents:** the model fills in the shipment.
4. **Review:** only the doubtful fields are red. "Is a declaration needed?" (500 kg / 10,000 lei) and ANAF's official XSD and business rules run here.
5. **Send to the ANAF simulator:** the UIT comes back. *(ANAF's own rules and responses.)*
6. **Driver app:** large UIT, QR code, valid 15 days from the transport date; the driver taps **Delivered**.
7. **Office:** confirms the delivery.

**8. Why you can trust it: the AI reads, the code decides**
- AI reading accuracy: **98% of fields right (649 of 662)** on 26 documents in 11 languages, including 5 real papers. **Ministral 3B**, running locally on a laptop, 6 December 2026. The prompt and the code were tuned on these documents.
- Why Ministral 3B: **3x faster** (seconds per paper instead of 21-74 s), **3 GB instead of 6.5 GB**, runs on an ordinary office laptop with no API bill, and the invoices never leave the machine. The bigger Qwen 3.5 9B scored 99.7% (634 of 636), under 2 points more. Switching to it is one setting.
- The AI never declares. **Plain code double-checks every number and field** against ANAF's official schema and rules, the CUI check digit, the weight and value limits, and the sums.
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

**9b. Lean Canvas** *(optional slide)*: see `docs/LEAN_CANVAS.md`.

**10. Roadmap**
- **Now:** invoice → checked XML → ANAF simulator → UIT → driver.
- **Next:** real ANAF filing with the company certificate, email inbox capture, Saga export.
- **Then:** multi-client mode for forwarders and accountants, GPS hand-off.
- **Later:** Hungary EKÁER, Poland SENT, and the EU **eFTI** platform (authorities must accept digital freight data from **9 July 2027**).

**11. Closing**
> **The supplier's invoice goes in. The UIT comes out on the driver's phone.**
