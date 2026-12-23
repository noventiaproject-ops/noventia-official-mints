# Official mints on Solana, with the issuer's proof

Which mint on Solana is the one the issuer of an asset publishes, and how anyone can check it. One file, `lists/official-mints.json`: 2,050 entries for stablecoins, tokenized stocks and a tokenized fund, each with where the issuer names the mint and what the mint says about itself on chain.

Snapshot of 30 November 2026, list version 3. Noventia's check uses this list for the reason "Not the official mint": a token that uses the name or the ticker of a listed asset under another mint. The check's list has moved on since then: on 23 December 2026 its answers name version 7. `GET https://core.noventia.app/v1/public/stocks` gives the version in force, with no key.

## Why a proof per entry

Lists of verified tokens exist. The ones we read show no proof per entry: no link to the issuer's own publication, no day of the read, no history of changes. Solana also has no convention for an issuer to state its mints on its own domain. A reader who meets two tokens called AAPL has no public place to see which issuer stands behind which mint, and on what evidence. Here each entry carries it.

## The proof

Two readings, each anyone can repeat with no key:

| Reading | What is read | What it shows |
|---|---|---|
| `issuer-publication` | A page, a file or a public API on the issuer's own domain that names the mint | The issuer names the mint |
| `mint-metadata` | The mint's own metadata on chain: its URI, on the issuer's domain | The mint points at the issuer |

Anyone can create a mint whose metadata points at another company's domain, so the second reading alone proves little. An entry says what it has:

| `proof` | Meaning |
|---|---|
| `both-ways` | The issuer names the mint, and the mint's metadata is on the issuer's domain |
| `issuer-names-mint` | The issuer names the mint; its metadata is kept elsewhere (older token program) |
| `mint-names-issuer` | Only the mint's metadata points at the issuer; no publication of the issuer naming the mint was found yet |
| `none` | Neither reading holds |
| `conflict` | The issuer's sources name different mints for one ticker. Such an entry is not official, and its ticker marks no other token as a copy, until the issuer's sources agree |

The release of 30 November 2026, list version 3: 2,045 entries `both-ways`, 2 `issuer-names-mint` (USDC, USDT), 1 `mint-names-issuer` (BUIDL: the issuer's announcement page does not carry the mint in its text), 2 `conflict` (TEFx).

## An entry

```json
{
 "mint": "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
 "kind": "tokenized-stock",
 "ticker": "AAPLx",
 "name": "Apple xStock",
 "issuer": { "name": "xStocks (Backed Finance)", "domains": ["xstocks.fi", "backed.fi"] },
 "isin": "CH1436219187",
 "underlying": { "ticker": "AAPL", "isin": "US0378331005" },
 "chain": { "tokenProgram": "token-2022", "decimals": 8, "mintAuthority": "…", "freezeAuthority": "…", "slot": 475000000 },
 "proof": "both-ways",
 "proofs": [
  { "type": "issuer-publication", "url": "https://xstocks.fi/us/products", "onIssuerDomain": true, "format": "html", "readOn": "2026-11-29", "namesMint": true, "sha256": "…" },
  { "type": "mint-metadata", "uri": "https://xstocks-metadata.backed.fi/tokens/Solana/AAPLx/metadata.json", "onIssuerDomain": true, "name": "Apple xStock", "symbol": "AAPLx", "updateAuthority": "…", "slot": 475000000 }
 ],
 "history": [{ "on": "2026-11-30", "change": "added", "version": 3 }]
}
```

| Field | Meaning |
|---|---|
| `mint`, `ticker`, `name`, `kind` | The mint, and the asset as its issuer names it. `kind`: `stablecoin`, `tokenized-stock` or `tokenized-fund` |
| `issuer.name`, `issuer.domains` | The issuer, and the domains taken as its own |
| `isin`, `underlying` | Where the issuer publishes them: the token's ISIN, and the share behind it |
| `matchTicker` | `false` when the ticker reads as a common word, or is a plain exchange ticker that ordinary tokens use too: another mint with that ticker is not taken for a copy on the ticker alone. The name and the mint still match. Absent means true |
| `conflictWith` | With `conflict`: the other mint the issuer's sources name for the same ticker |
| `chain` | Read on chain at `slot`: the token program, the decimals, who holds the mint and the freeze authority |
| `proofs[]` | Each reading: the address read, the day, whether it names the mint, the SHA-256 of what was read |
| `history[]` | Each change of the entry: added, changed, or no longer named by the issuer, with the day and the list's version |

`lists/official-mints.schema.json` is the JSON Schema of the file. `releases.json` holds the SHA-256 of each release's file, so a copy can be checked against it.

An entry is not deleted. When an issuer stops naming a mint, the entry stays with that change in its history, so an earlier answer can still be explained.

## Sources

| Issuer | Publication read | Metadata host |
|---|---|---|
| Circle (USDC) | developers.circle.com, the contract addresses page | none: older token program |
| Tether (USDT) | tether.to, the supported protocols page | none: older token program |
| Paxos (PYUSD) | paxos.com/pyusd | token-metadata.paxos.com |
| xStocks (Backed Finance) | xstocks.fi, the products page; the ISIN from its public assets file | xstocks-metadata.backed.fi |
| Ondo Global Markets | docs.ondo.finance, the token registry | app.ondo.finance |
| Securitize | the stocks catalog its stocks page loads, on id.securitize.io | metadata.securitize.io |
| Securitize (BUIDL) | the announcement page on securitize.io | metadata.securitize.io |

A page's hash changes when its layout changes, so `sha256` records what was read on that day rather than a stable fingerprint of the rows.

## Rebuild it yourself

```sh
node scripts/build.mjs
```

Node 20 or newer, no key, no dependency. The script reads Noventia's public list (`https://core.noventia.app/v1/public/stocks`, no key) for which mints and which version, then each issuer's publication and each mint's account on a public Solana RPC (`--rpc <url>` to use another). It writes `lists/official-mints.json` and adds the release to `releases.json`. The same day's build gives the same entries; the hashes of the pages change when the pages do.

## What the list does not say

* An entry says the issuer names this mint. It says nothing about the asset's value or its risks.
* A mint that is absent is not in the list, and nothing more is concluded from that.
* It is not a legal or regulatory register.

## A file for issuers, proposed

An issuer could state its mints in one small file on its own domain, for example `/.well-known/solana-mints.json`: the mints, their tickers and the day of the statement. With the mint's metadata pointing back at the domain, that gives the proof both ways with nothing to parse. No issuer serves such a file today. If you issue assets on Solana and want to discuss it, write to support@noventia.xyz.

## Corrections

Open an issue with the mint, the issuer and the link to the issuer's own publication. A change is made in Noventia's list first, with a new version, and then appears here.

## License

Two licenses, so that reuse of the data credits its source:

* **Data**: the files in `lists/` and `releases.json` are under [CC BY 4.0](LICENSE-DATA). Reuse them freely; name "Noventia official mints" and link this repository.
* **Code**: `scripts/` is under the [MIT License](LICENSE).

The mints, tickers, names and ISINs are the issuers' public statements; each entry links the publication it was read from.
