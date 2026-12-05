# EUR conversion on Review + large driver buttons — design

Approved by Aron, 2026-12-05.

## 1. Convert a typed EUR value (operator, Review)
Why: values read from an EUR invoice are converted by the backend; a value typed by hand is not.
- Under each goods line's "Value excl. VAT, lei": a "Convert from EUR" link → one row: EUR amount + Convert.
- Rate: `GET /exchange-rates/EUR?date=` with the invoice document's date (YYYY-MM-DD), else none (server: today).
- Fills `valueLei` through the existing save (rounded to 2 decimals); shows
  "1240.5 EUR × 4.9762 (BNR, 2026-12-05) = 6172.94 lei".
- 404 → "No BNR rate for that day. Type the value in lei."; other errors → their message. EN + RO.
- Not built: other currencies, a typed rate. Approaches: a full currency picker was skipped (EUR is the case).

## 2. Large driver buttons (driver app)
Why: gloved hands in a cab (taste audit). `AppButton` gets `size?: "large"` → min height
`LARGE_TOUCH_SIZE = 76` (tokens). Used on: Delivered, Yes delivered, Send to office (truck change),
Send papers (My trips and Send papers screen), Take photo; the driver picker rows grow to 76 too.
Everything else, and the operator app, unchanged.
