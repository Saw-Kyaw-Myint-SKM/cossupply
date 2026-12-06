# Example Excel/CSV request files

## `cosupply-example-items.xlsx`

Use this file on `/quotations/new/excel` to exercise the catalog matching UI.
It assumes the demo dataset is seeded.

| Row | Item name | Quantity | Unit | SKU | Expected |
|---|---|---|---|---|---|
| 2 | USB-C Fast Charger 30W MDL-0001 | 5 | pcs | SKU-0001 | Matched by SKU |
| 3 | wireless optical mouse mdl-0002 | 3 | pcs | — | Matched by normalized name |
| 4 | Stainless Steel Stock Pot | 2 | pcs | — | Possible matches (3) |
| 5 | Unknown custom item XYZ | 4 | box | — | Not in catalog |
| 6 | Broken row | 0 | pcs | — | Skipped (quantity invalid) |

Expected customer preview: `5 rows · 4 accepted · 1 skipped`, with matched,
possible, and unmatched catalog badges.

Expected Admin page: the request appears under **Excel / CSV uploads** with
`2 need review`; the import panel shows the matched product, possible matches,
and the skipped row.
