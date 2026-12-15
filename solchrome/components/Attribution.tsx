// CoinGecko asks for a visible credit close to its data, once per page.
// https://brand.coingecko.com/resources/attribution-guide
export default function Attribution() {
  return <p className="attribution">
    <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Powered by CoinGecko API</a>
    <span aria-hidden="true"> · </span>
    <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">On-chain data provided by GeckoTerminal</a>
  </p>;
}
