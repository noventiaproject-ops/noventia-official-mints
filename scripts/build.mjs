// Builds lists/official-mints.json from public sources only, with no key:
//   1. the list Noventia's core uses (GET https://core.noventia.app/v1/public/stocks, no key) and its version;
//   2. each issuer's own publication, checked for the mint;
//   3. each mint's state on chain (a public Solana RPC), checked for metadata on the issuer's domain.
// Then writes the release's SHA-256 into releases.json.
//   node scripts/build.mjs [--core-list <saved answer of the core's list, all pages in one JSON array>] [--rpc <url>]
// Needs Node 20 or newer. Inputs are read as data; a source that fails to answer stops the build.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({ options: { "core-list": { type: "string" }, rpc: { type: "string" } } });
const RPC = args.rpc ?? "https://api.mainnet-beta.solana.com";
const UA = { "user-agent": "noventia-official-mints/1.0" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => createHash("sha256").update(s).digest("hex");
const day = new Date().toISOString().slice(0, 10);

async function text(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(60_000) }).catch(() => null);
    if (res?.ok) return res.text();
    await sleep(3000 * (attempt + 1));
  }
  throw new Error(`${url}: no answer`);
}

// ---- 1. The core's list ----
let core;
if (args["core-list"]) core = JSON.parse(readFileSync(args["core-list"], "utf8"));
else {
  core = { version: null, stocks: [] };
  for (let after = null, page = 0; page < 20; page++) {
    const j = JSON.parse(await text(`https://core.noventia.app/v1/public/stocks?limit=500${after ? `&after=${encodeURIComponent(after)}` : ""}`));
    core.version ??= j.version;
    core.stocks.push(...j.stocks);
    if (!j.next) break;
    after = j.next;
  }
}
if (!Number.isInteger(core.version)) throw new Error("the core's list has no version");

// The stablecoins the core lists beside the stocks (its answer of /v1/public/stocks holds the stocks and funds).
const STABLECOINS = [
  { ticker: "USDC", name: "USD Coin", kind: "stablecoin", issuer: "Circle", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  { ticker: "USDT", name: "Tether USD", kind: "stablecoin", issuer: "Tether", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" },
  { ticker: "PYUSD", name: "PayPal USD", kind: "stablecoin", issuer: "Paxos (PayPal USD)", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo" },
];

// ---- 2. The issuers: their domains and the publication that names their mints ----
const ISSUERS = {
  "xStocks (Backed Finance)": { domains: ["xstocks.fi", "backed.fi"], url: "https://xstocks.fi/us/products", format: "html" },
  "Ondo Global Markets (Ondo Finance)": { domains: ["ondo.finance"], url: "https://docs.ondo.finance/partner-docs/tokens", format: "html" },
  // The core names the stocks page; the page loads this catalog, which is what names the mints.
  Securitize: { domains: ["securitize.io"], url: "https://id.securitize.io/gw/instant-trading-gw/v2/stocks/catalog", format: "json" },
  "Securitize (BlackRock USD Institutional Digital Liquidity Fund)": { domains: ["securitize.io", "blackrock.com"], url: "https://securitize.io/learn/press/blackRock-and-securitize-debut-new-buidl-share-class-on-solana-network", format: "html" },
  Circle: { domains: ["circle.com"], url: "https://developers.circle.com/stablecoins/usdc-contract-addresses", format: "html" },
  Tether: { domains: ["tether.to"], url: "https://tether.to/en/supported-protocols/", format: "html" },
  "Paxos (PayPal USD)": { domains: ["paxos.com", "paypal.com"], url: "https://www.paxos.com/pyusd", format: "html" },
};
// Tickers that read as a common word, or a plain exchange ticker: another mint that uses one is not a copy on the
// ticker alone (the core's rule; the name and the mint still match).
const COMMON_WORD_TICKERS = new Set(["LIon", "JDon", "BACon", "SOon", "AIon", "TMon", "CATon", "MUon", "HALon", "TENon", "SNAPon", "SPOTon", "LITEon", "AMEx", "CATx", "CHADx", "VRTx", "ADTx", "WMTx", "CRLx", "HSTx", "TXTx", "QNTx", "CHEx", "BT.Ax", "EMGx", "WECx", "DOXx", "GENx", "VELOx", "MARx", "SNAx", "OKEx", "PRIx", "DOCx"]);
// A ticker whose issuer names more than one mint: not official, and it marks no copies, until the issuer's sources agree.
const CONFLICTS = { TEFx: ["Xszk5DEpbPsFaqHJKR7ScBye5HwxxyxV9kmmVUvhTmD", "XsUShG8vjDVvpduyiY3jDbVif8ivGeAu3dB6RtmXJZ3"] };
const CONFLICT_ROWS = { TEFx: { ticker: "TEFx", name: "Telefonica xStock", kind: "tokenized-stock", issuer: "xStocks (Backed Finance)" } };

// A conflicting ticker is listed with both its mints, whatever the core's list holds for it.
const rows = [...STABLECOINS, ...core.stocks].filter((r) => !CONFLICTS[r.ticker]);
for (const [ticker, mints] of Object.entries(CONFLICTS)) for (const mint of mints) rows.push({ ...CONFLICT_ROWS[ticker], mint });
const unknown = [...new Set(rows.map((r) => r.issuer))].filter((i) => !ISSUERS[i]);
if (unknown.length) throw new Error(`issuers with no source here: ${unknown.join(", ")}`);

const publications = {};
for (const [issuer, s] of Object.entries(ISSUERS)) {
  if (!rows.some((r) => r.issuer === issuer)) continue;
  const body = await text(s.url);
  publications[issuer] = { body, sha256: sha(body) };
}
// xStocks also publishes a file with the ISIN of each token; it is read for the ISIN only.
const isin = new Map();
for (let p = 0; p < 40; p++) {
  const j = JSON.parse(await text(`https://api.xstocks.fi/api/v2/public/assets?page=${p}`));
  for (const a of j.nodes ?? []) for (const d of a.deployments ?? []) if (d.network === "Solana") isin.set(d.address, { isin: a.isin ?? null, underlying: a.underlyingSymbol ? { ticker: a.underlyingSymbol, isin: a.underlyingIsin ?? null } : null });
  if (!j.page?.hasNextPage) break;
  await sleep(400);
}

// ---- 3. The chain ----
const chain = new Map();
let slot = null;
for (let i = 0; i < rows.length; i += 100) {
  const batch = rows.slice(i, i + 100).map((r) => r.mint);
  let done = false;
  for (let attempt = 0; attempt < 6 && !done; attempt++) {
    const res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json", ...UA }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getMultipleAccounts", params: [batch, { encoding: "jsonParsed", commitment: "finalized" }] }) }).catch(() => null);
    const j = res?.ok ? await res.json().catch(() => null) : null;
    if (j?.result) {
      slot ??= j.result.context.slot;
      j.result.value.forEach((a, k) => chain.set(batch[k], a));
      done = true;
    } else await sleep(5000 * (attempt + 1));
  }
  if (!done) throw new Error("the chain did not answer");
  await sleep(1200);
}

// ---- The entries ----
const under = (host, domains) => domains.some((d) => host === d || host.endsWith(`.${d}`));
const PROGRAMS = { TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "spl-token", TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "token-2022" };
const entries = rows.map((r) => {
  const s = ISSUERS[r.issuer];
  const a = chain.get(r.mint);
  const info = a?.data?.parsed?.info ?? null;
  const meta = (info?.extensions ?? []).find((e) => e.extension === "tokenMetadata")?.state ?? null;
  let host = null;
  try { host = meta?.uri ? new URL(meta.uri).hostname : null; } catch { host = null; }
  const names = publications[r.issuer].body.includes(r.mint);
  const points = host !== null && under(host, s.domains);
  const conflict = Object.entries(CONFLICTS).find(([, mints]) => mints.includes(r.mint));
  const x = isin.get(r.mint);
  return {
    mint: r.mint,
    kind: r.kind,
    ticker: r.ticker,
    name: r.name,
    issuer: { name: r.issuer, domains: s.domains },
    ...(x?.isin ? { isin: x.isin } : {}),
    ...(x?.underlying ? { underlying: x.underlying } : {}),
    ...(r.issuer === "Securitize" || COMMON_WORD_TICKERS.has(r.ticker) ? { matchTicker: false } : {}),
    chain: a ? { tokenProgram: PROGRAMS[a.owner] ?? a.owner, decimals: info?.decimals ?? null, mintAuthority: info?.mintAuthority ?? null, freezeAuthority: info?.freezeAuthority ?? null, slot } : null,
    proof: conflict ? "conflict" : names && points ? "both-ways" : names ? "issuer-names-mint" : points ? "mint-names-issuer" : "none",
    ...(conflict ? { conflictWith: conflict[1].filter((m) => m !== r.mint) } : {}),
    proofs: [
      { type: "issuer-publication", url: s.url, onIssuerDomain: under(new URL(s.url).hostname, s.domains), format: s.format, readOn: day, namesMint: names, sha256: publications[r.issuer].sha256 },
      ...(meta ? [{ type: "mint-metadata", uri: meta.uri, onIssuerDomain: points, name: meta.name, symbol: meta.symbol, updateAuthority: meta.updateAuthority ?? null, slot }] : []),
    ],
    history: [{ on: day, change: "added", version: core.version }],
  };
});
entries.sort((a, b) => a.kind.localeCompare(b.kind) || a.issuer.name.localeCompare(b.issuer.name) || a.ticker.localeCompare(b.ticker) || a.mint.localeCompare(b.mint));

const list = { id: "official-mints", kind: "official-mint", title: "Official mints", version: core.version, asOf: day, slot, entries };
const json = `${JSON.stringify(list, null, 1)}\n`;
writeFileSync("lists/official-mints.json", json);
let releases = [];
try { releases = JSON.parse(readFileSync("releases.json", "utf8")); } catch { releases = []; }
releases = releases.filter((r) => r.version !== core.version);
releases.push({ version: core.version, file: "lists/official-mints.json", sha256: sha(json), entries: entries.length, builtOn: day });
writeFileSync("releases.json", `${JSON.stringify(releases, null, 1)}\n`);

const count = (f) => entries.reduce((m, e) => ((m[f(e)] = (m[f(e)] ?? 0) + 1), m), {});
console.log(JSON.stringify({ version: core.version, entries: entries.length, notOnChain: entries.filter((e) => !e.chain).length, byIssuer: count((e) => e.issuer.name), proof: count((e) => e.proof), matchTickerFalse: entries.filter((e) => e.matchTicker === false).length, withIsin: entries.filter((e) => e.isin).length, sha256: sha(json) }, null, 1));
