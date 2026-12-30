# How well does it find problems?

Tested on 30 December 2026 with made-up statements. **No real person's statement has been tested**, so these numbers show that the rules do what they should, not how often they are right in real life. The statements and the rules have the same author.

## Method
`tools/statements` writes statements in six layouts modelled on common Indian bank and card downloads. Each has known problems planted in it, and awkward things that are fine. The layouts are imitations, not files from those banks.

The first version was scored, the rules were fixed, and the final score uses statements made afterwards with new random numbers.

| Set | People x layouts | Rows read correctly | Planted problems found | Extra alerts per statement |
|---|---|---|---|---|
| First version, everyday | 10 x 6 | 50 of 60 files | 193 of 240 | 8.2 |
| Final, everyday (new statements) | 30 x 6 | 180 of 180 files | 720 of 720 | 0.4 |
| Final, harder (new statements) | 48 x 6 | 288 of 288 files | 960 of 960 | 2.5 |

The harder people eat the same breakfast at the same price every day, pay rent on irregular days, get refunds, buy flights, and have a single month or a whole year of data. The layouts repeat the same people, so there are 78 different histories, not 468. By length, the harder set averages 0.1 extra alerts for one month, 3.1 for six months and 4.2 for a year; the worst year had 7.

## What the extra alerts are
In the harder set, just over half are large first payments that happen to be fine, such as an insurance premium or a flight. The next largest group is fuel: two round ₹500 payments within a day look exactly like a double charge. The rest are unusually big shopping trips.

## Damaged files
1,200 statements were damaged at random: cut short, bytes changed, quotes inserted, pieces deleted, saved as UTF-16, lines shuffled. None crashed the reader. 260 were refused with a message. In the others, rows that could not be read were counted and reported. A row that lost or gained a column is now reported instead of read, because the account balance could pass for a payment: payments larger than any real one fell from 339 to 49 among about 143,000 rows. A changed digit that still looks like a number cannot be noticed.

## What testing changed
- A second "Dr / Cr" column (for the balance) was read as the payment's, so all spending became income.
- UPI lines without a name, city names on card lines and QR sticker numbers split or merged shops.
- Refunded charges, cash withdrawals and prices paid every day were reported as double charges.
- Flights were compared with metro rides.

## Run it
`mvn test` checks twelve of these statements through the real API (`StatementFilesTest`). `python3 tools/statements/everyday.py out 0 10` and `python3 tools/statements/harder.py 0 8 out` write more.
