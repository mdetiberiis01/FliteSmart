// "bot" must end a word, and the phone brand Cubot is not a crawler.
const CRAWLER = /(?<!cu)bot\b|crawl|spider|slurp|facebookexternalhit|meta-externalagent|mediapartners|google-inspectiontool|googleother|bingpreview|lighthouse/i;

export function isCrawler(userAgent: string | null): boolean {
  return CRAWLER.test(userAgent ?? '');
}
