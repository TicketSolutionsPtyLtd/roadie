---
'@oztix/roadie-core': minor
---

`currencyFormat` takes `currencyDisplay: 'code'`, which names any currency by its code, so Australian dollars read "AUD 344.90" rather than "$344.90". Use it on the total of a tax invoice, receipt, or order email, and on any page where the event or the buyer is outside Australia, as Content > Language and grammar > Prices says. The default, `'symbol'`, is unchanged.
