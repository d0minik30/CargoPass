# LinkedIn post draft (PoliHack v.20)

Images, in this order (a carousel), screenshots of the final app (6 Dec 2026, English UI):
`1-driver-uit.png`, `2-office-inbox.png`, `3-review-flags.png`, `4-anaf-xml-valid.png`,
`5-uit-issued.png`, `6-pipeline.png`, `7-lean-canvas.png`. Fill in the [brackets] before posting.

---

We missed 3rd place at PoliHack v.20 by 0.04 points. The jury's reason: the pitch didn't go deep enough on the business side.

That one stings, and it taught me something I'd argued against.

I used to say that with AI tools, the "what" matters most. Anyone can ship code fast now, so the idea and the product are what set you apart. I still think that's half true. But a hackathon jury isn't only asking "what did you build?" They're asking "how will this reach customers and make money?" Who pays, through which channel, at what price, and why they'd switch. We had answers to all of that. They sat on one slide and a backup Lean Canvas, when they should have been half the talk.

What we built in 48 hours: CargoPass.

Every truck bringing goods over 500 kg or 10,000 lei into Romania needs a UIT code from ANAF's e-Transport system. Billing software handles sales on its own. For goods bought abroad, someone still types the foreign invoice and CMR into the portal by hand. An accountant showed us a real case: 4 French invoices, 2 UITs, 36 minutes. Then the code goes to the driver on WhatsApp. Getting it wrong costs 20,000 to 100,000 lei per offence.

So:
→ the office uploads a photo or PDF of the invoice and CMR
→ a small AI model running locally fills in the declaration
→ our code checks every field against ANAF's official XSD schema and business rules, and only the failing fields turn red
→ one person approves, and the UIT lands on the driver's phone with a QR code and a countdown, even offline

The model read 649 of 662 fields right (98%) on 26 documents in 11 languages, on an ordinary laptop. It never sends anything itself; a person approves every declaration.

Next hackathon, the business slides get the same care as the code.

Huge thanks to my team [@teammate1 @teammate2 @teammate3 @teammate4] and to the PoliHack organisers [@PoliHack] for a great weekend.

#hackathon #PoliHack #AI #logistics #eTransport #startup

---

## Image captions (if you post them one by one)

1. The driver's view: the UIT, a QR code and days left, in Romanian or English.
2. The office inbox: every shipment sorted by what it needs next.
3. The operator fixes only what's flagged, here a missing customs code and delivery address. Approve stays locked until they're fixed.
4. The declaration passes ANAF's schema and business rules before anything is sent.
5. UIT issued (by our ANAF simulator), with the countdown and the driver it went to.
6. How it works, from invoice to the driver's phone.
7. The Lean Canvas we had as a backup slide. In hindsight, it belonged in the main talk.
