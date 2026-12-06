<!-- Slide number: 1 -->
![Driver app showing the UIT code, a QR code and 15 days left](Driver UIT screenshot)
CargoPass
Reads the supplier's invoice and sends the UIT code to the driver's phone.
Team HouseOfHalTech, PoliHack v20, AppDev

### Notes:
Goods coming into Romania by truck need a UIT code from ANAF. Our app reads the supplier's invoice, declares the transport and puts the code on the driver's phone.

<!-- Slide number: 2 -->
Every truck carrying goods into Romania needs a UIT
2.82 million
37,011
companies declared that month
UIT codes issued by ANAF in March 2025
About 700,000
Who declares
![preencoded.png](undefined icon)
The owner of the goods. Forwarders often do it for their clients.
were for international transport (our estimate)
2

### Notes:
In March 2025 ANAF issued 2.82 million UIT codes. 37,011 companies declared that month, 78% of them for international transport. Our estimate is about 700,000 international UITs a month.

<!-- Slide number: 3 -->
The lowest fine is 20,000 lei

### Chart: e-Transport fines in million lei, rounded

| Category | Fines |
| --- | --- |
| 2024 (from July) | 25.0 |
| 2025 | 26.0 |
| Q1 2026 | 10.0 |

20,000 lei
per offence, and most fines are close to it
Repeat offences
![preencoded.png](undefined icon)
15%, then 50%, then 100% of the goods confiscated
Most common
![preencoded.png](undefined icon)
No UIT, an expired UIT, or transit goods unloaded in Romania
Source: ANAF Antifraud figures reported by startupcafe.ro and hotnews.ro
3

### Notes:
2024 from July: 1,607 sanctions, 24.9 million lei. 2025: 1,266 sanctions, 26.2 million lei. First quarter of 2026: 484 sanctions, about 10 million lei. The average fine is about 20,600 lei, so almost every fine is the minimum.

<!-- Slide number: 4 -->
Typing the invoice in is the slow part
One case from an accountant we spoke to
€94
4
2
36 min
![preencoded.png](Arrow 1)
![preencoded.png](Arrow 2)
invoices from France
UITs, one per delivery address
from the e-mail to the UITs
per year for SmartBill
with the e-Transport add-on
Oblio includes e-Transport for free.
Typed by hand
Sent on WhatsApp
![preencoded.png](undefined icon)
![preencoded.png](undefined icon)
into ANAF's SPV portal
the UIT goes to the driver
Neither reads a foreign invoice.
UNTRR, the hauliers' association: a rejected or late UIT costs 15 to 60 minutes
4

### Notes:
SmartBill with e-Transport is about 94 euro a year and Oblio's e-Transport is free. Neither reads a foreign invoice or a CMR, so someone types them in. In the case we saw, 4 French invoices became 2 UITs, split by delivery address. It took about 36 minutes, with Excel and an AI chat, and the data was still typed into SPV by hand.

<!-- Slide number: 5 -->
Billing software only declares sales
![preencoded.png](Sales check icon)
![preencoded.png](Purchases cross icon)
Sales
Purchases
SmartBill, Oblio and Saga create the declaration from the invoice they issued.
The invoice and the CMR come from a supplier abroad. Someone at the company types them in.
5

### Notes:
SmartBill, Oblio and Saga declare goods you sell, because they issued the invoice. For goods you buy abroad, the paper comes from the supplier and nothing reads it. That is the part we automate.

<!-- Slide number: 6 -->
How it works
![preencoded.png](Step 1 icon)
![preencoded.png](Step 2 icon)
![preencoded.png](Step 3 icon)
![preencoded.png](Step 4 icon)
![preencoded.png](Step 5 icon)
![preencoded.png](Flow arrow 1)
![preencoded.png](Flow arrow 2)
![preencoded.png](Flow arrow 3)
![preencoded.png](Flow arrow 4)
Capture
Read
Check
Send
Driver
Photo or PDF of the invoice and the CMR
A local model fills in the shipment fields
ANAF's schema and rules; errors in red
The UIT comes back in a few seconds
Code, QR and days left, also offline
The model only fills in fields. Our code checks them, and a person approves before anything is sent.
6

### Notes:
The operator takes a photo of the invoice and the CMR. The model fills in the fields. Our code checks them against ANAF's rules. The operator approves, the app sends the declaration and the UIT goes to the driver.

<!-- Slide number: 7 -->
The operator fixes only the flagged fields
![German supplier invoice used in the demo](Invoice photo)
![Review screen: UIT required, 2 errors, 1 warning](Review screenshot)
UIT needed?
![preencoded.png](undefined icon)
Checked against 500 kg and 10,000 lei
ANAF rules
![preencoded.png](undefined icon)
Schema and business rules run before sending
![preencoded.png](Invoice to review arrow)
Source
![preencoded.png](undefined icon)
Each field links to the page it came from
7

### Notes:
Here the plate has spaces and one NC code is missing, so those two fields are red. The gross weight differs from the CMR, which is a warning. Everything else was read from the invoice.

<!-- Slide number: 8 -->
From approval to the driver's phone
![Declaration XML valid against ANAF schema v2, with a Send to ANAF button](Declaration screenshot)
![Shipment declared, with its UIT and 15 days left](Office UIT screenshot)
![Driver app: UIT, QR code and days left](Driver UIT screenshot)
2  The ANAF simulator returns a UIT
Driver app
![preencoded.png](undefined icon)
Romanian or English, works offline, reminds before the UIT expires
1  The XML passes ANAF's schema
3  The driver sees it
8

### Notes:
The declaration is built as ANAF's XML and checked against the official schema. Our ANAF simulator uses ANAF's own rules and answers. The UIT shows up on the driver's phone within seconds, with a QR code and the days left. The driver can report a truck change or mark the load delivered.

<!-- Slide number: 9 -->
How well the model reads
86%
The model sends nothing
![preencoded.png](undefined icon)
Our code checks every field against ANAF's rules
Missing means empty
![preencoded.png](undefined icon)
A value it cannot read stays empty and is flagged
of fields read correctly
59 of 69 checks on 4 test documents, Ministral 3B running locally, before prompt tuning
Audit log
![preencoded.png](undefined icon)
Records what was read, who changed it and who approved
9

### Notes:
We measured 59 correct out of 69 checks on four test documents with Ministral 3B on a laptop. The errors were things like a currency and a plate prefix, and the operator sees them on the review screen. We are working on the prompt to raise this.

<!-- Slide number: 10 -->
Pricing we propose
![preencoded.png](Tier icon 1 icon)
![preencoded.png](Tier icon 2 icon)
![preencoded.png](Tier icon 3 icon)
Small importers
Companies buying from other EU countries
Forwarders and accounting firms
Free
€5
€19
up to 30 UIT a month
a month, up to 300 UIT
a month per client company
We have not yet measured how many minutes it saves per UIT.
10

### Notes:
Forwarders declare for their clients many times a day, so they pay per client. We have no data yet on what customers would pay; these prices sit below SmartBill's e-Transport setup.

<!-- Slide number: 11 -->
What comes after the hackathon
Now
Next
Then
Later
This demo: invoice to UIT to driver, with the ANAF simulator
Real ANAF filing with the company certificate, invoices from e-mail, export to Saga
Several client companies in one account, GPS data to ANAF
Hungary (EKÁER), Poland (SENT), and the EU eFTI platform from 9 July 2027
11

### Notes:
Sending to the real ANAF needs the company's qualified certificate, so that is the next step. From 9 July 2027 authorities in the EU must accept electronic freight data through eFTI.

<!-- Slide number: 12 -->
![UIT card from the driver app](UIT card)
SmartBill declares what you sell.
CargoPass declares what you buy.
Thank you. Questions?

### Notes:
SmartBill declares what you sell. We declare what you buy, starting from the supplier's paper.
