---
'@oztix/roadie-core': minor
---

Add `formatCurrency(amount, options)` to `@oztix/roadie-core/number`, which returns an amount as the house writes it, with the same options as `currencyFormat`. `showCountry: true` names Australian dollars, as the Australian Government Style Manual does: `A$344.90`. Any other currency already names itself (`NZD 50.00`) and reads the same either way. Use it on the total of a tax invoice, receipt, or order email, and of any page where the event or the buyer is outside Australia, as Content > Language and grammar > Prices says.
