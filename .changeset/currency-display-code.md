---
'@oztix/roadie-core': minor
---

Add `formatCurrency(amount, options)` to `@oztix/roadie-core/number`, which returns an amount as the house writes it, with the same options as `currencyFormat`. `showCountry: true` names which dollars, as the Australian Government Style Manual does: `A$344.90`, `NZ$50.00`, `US$20.00`. Use it on the total of a tax invoice, receipt, or order email, and of any page where the event or the buyer is outside Australia, as Content > Language and grammar > Prices says. `currencyFormat` is unchanged.
