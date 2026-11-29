# Official mints, with the issuer's proof

A draft: the design and the data format of one new list. Nothing here is used by the core yet, and the sample file is a sample.

## What it is

A machine-readable list that answers one question: which mint on Solana is the one the issuer of an asset publishes. Each entry carries its proof: where the issuer names the mint, when that was read, and what the mint says about itself on chain. Open data under CC BY 4.0, like the [Noventia lists](https://github.com/noventiaproject-ops/noventia-lists).

It covers stablecoins and tokenized stocks first. The core already holds such a list (about 1,960 mints on 20 November 2026: stablecoins and the tokenized stocks of xStocks, Ondo and Securitize) and uses it for the reason "Not the official mint". This design adds the proof and the history to each row and makes the list public.

## What is missing today

* Lists of verified tokens exist. The ones read for this design show no proof per entry: no link to the issuer's own publication, no day of the read, no history of changes.
* Solana has no convention for an issuer to state its mints on its own domain, the way `stellar.toml` works on Stellar.
* A reader who meets two tokens called AAPL has no public place to see which issuer stands behind which mint, and on what evidence.

## The proof of an entry

Two independent readings, each anyone can repeat with no key:

| Proof | What is read | What it shows |
|---|---|---|
| `issuer-publication` | A page, a file or a public API on the issuer's own domain that names the mint | The issuer names the mint |
| `mint-metadata` | The mint's own metadata on chain: its URI, on the issuer's domain | The mint names the issuer |

Each alone is weaker than both. Anyone can create a mint whose metadata points at another company's domain, so `mint-metadata` alone proves nothing and is recorded only next to the other. An entry says which it has:

| `proof` | Meaning |
|---|---|
| `both-ways` | The issuer names the mint and the mint's metadata is on the issuer's domain |
| `issuer-names-mint` | The issuer's publication names the mint; the metadata was not read or is elsewhere |
| `mint-names-issuer` | Only the mint's own metadata points at the issuer. Not enough to enter the list |
| `none` | No proof read. Not in the list |
| `conflict` | Two sources of the same issuer name different mints for one ticker. Such an entry is not official, and its ticker marks no other token as a copy, until the issuer's sources agree |

Only `both-ways` and `issuer-names-mint` enter the list. Two more kinds have a place in the format and are not read in version 1: `issuer-file`, a file an issuer serves at a fixed path of its domain (proposed below), and `attestation`, a record by a third party on chain.

## The format of an entry

`lists/official-mints.sample.json` holds eight real entries read on 29 November 2026, two of them the TEFx conflict; `lists/official-mints.schema.json` is the schema.

| Field | Meaning |
|---|---|
| `mint` | The mint address |
| `kind` | `stablecoin`, `tokenized-stock` or `tokenized-fund` |
| `ticker`, `name` | As the issuer writes them |
| `issuer.name`, `issuer.domains` | The issuer, named word for word as the core names it, and the domains taken as its own |
| `matchTicker` | `false` when the ticker reads as a common word or a plain exchange ticker: another mint that uses it is not taken for a copy on the ticker alone. Absent means true |
| `conflictWith` | With the proof `conflict`: the other mint the issuer's sources name for the same ticker |
| `isin` | The token's ISIN, where the issuer publishes one |
| `underlying.ticker`, `underlying.isin` | For a tokenized stock: the share behind it |
| `chain` | Read on chain at `slot`: the token program, the decimals, who holds the mint and the freeze authority |
| `proof` | The summary above |
| `proofs[]` | Each reading: its type, the address read, the day, whether it names the mint, the SHA-256 of what was read |
| `history[]` | Every change of the entry with its day and the list's version: added, a field changed, the issuer stopped naming the mint |

The list's `version` is the whole number the core answers as `official.listVersion`, so an answer of the check, and later an attestation, names the release of the list it was made with. Each published release is to carry the SHA-256 of its file. The core's fields `source` and `readOn` are the `url` and `readOn` of the entry's `issuer-publication` proof.

An entry is not deleted. When an issuer stops naming a mint, the entry stays with that change in its history, so an old answer can still be explained.

## Sources, read on 29 November 2026

| Issuer | Source | Form | Names the mint | Mint's metadata on the issuer's domain |
|---|---|---|---|---|
| Circle (USDC) | developers.circle.com, the contract addresses page | HTML | yes | not read: an older token program, metadata kept apart |
| Tether (USDT) | tether.to, the supported protocols page | HTML | yes | not read: the same |
| Paxos (PYUSD) | the page the core cites is on solana.com, which is not the issuer's domain | HTML | not read (HTTP 429) | yes: token-metadata.paxos.com |
| xStocks (Backed Finance) | api.xstocks.fi, a public file with no key: 1,520 rows in 16 pages, with the ISIN of each token and of the share behind it | JSON | yes | yes: xstocks-metadata.backed.fi |
| Ondo Global Markets | docs.ondo.finance, the token registry | HTML, CSV | yes | yes: app.ondo.finance |
| Securitize | the catalog its stocks page loads, id.securitize.io | JSON | yes | yes: metadata.securitize.io |

What the first read found:

* The rule was run over every tokenized stock the core lists, 1,961 mints: 1,436 of xStocks, 474 of Ondo and 51 of Securitize. For all 1,961 the proof holds both ways: the issuer's publication names the mint, and the mint's metadata is on the issuer's domain with the same ticker. Every xStocks entry has an ISIN.
* The same read found 84 mints that xStocks names today and the core's list of 20 November does not hold yet. A daily read would have added each on the day it appeared.
* PYUSD needs a source on the issuer's own domain before it can keep its place under these rules. One exists to look for: the metadata file on paxos.com.
* One ticker, TEFx, has two mints today: the issuer's public file names one and its product page names the other. Both exist on chain with the issuer's mint authority and metadata on its domain. The rule alone would confirm both, so the format has the state `conflict` and such a ticker is held back.
* The public file is not stable between reads: 16 pages and 1,520 products at one read, 15 pages and 1,420 two hours later. A source is therefore read in full twice before a mint is taken as removed.
* A page's hash changes when the page's layout changes. The daily read therefore hashes the rows it took from the page, in one fixed order, and keeps the raw copy beside it.

## How the list is kept

1. Once a day a job reads each source and each mint's state on chain. The inputs are treated as untrusted data: a row that fails a check stops the read of that source.
2. It compares the rows with the day before. A new mint, a removed mint or a changed field becomes a line in `history` and a new version of the list.
3. A new mint from a known issuer enters with its proof. A new issuer is added by hand, with its domains, after its publication is read.
4. A change is made in the core first and then appears here, as with the Noventia lists.

## A file for issuers, proposed

An issuer could state its mints itself in one small file on its own domain, for example `/.well-known/solana-mints.json`: the mints, their tickers and the day of the statement. Together with the mint's metadata pointing back at the domain, that would give the proof both ways with no page to parse. This is a proposal to discuss with issuers. No issuer serves such a file today.

## What the list does not say

* An entry says the issuer names this mint. It says nothing about the asset's value or its risks.
* A mint that is absent is not in the list, and nothing more is concluded from that.
* It is not a legal or regulatory register.

## Open before version 1

* The terms of use of each source. xStocks, Ondo and Securitize state no licence for these files; the list would copy only mint, ticker, name and ISIN, and link the source.
* Which domains count as an issuer's own, and who decides when an issuer changes them.
* Whether the list is published as one file or one file per issuer: with about 2,000 entries one file is near 2 MB.
* Whether an entry is also written as an attestation on chain.
