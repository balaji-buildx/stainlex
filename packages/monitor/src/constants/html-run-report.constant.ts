import { slackFailedColor, slackPassedColor } from './slack-message.constant.js';

/**
 * The HTML run report's only styling, inline in its `<head>`: no external asset, no script (F48, the 2026-12-11
 * "View full run" note). The bar colours are the Slack card's.
 */
export const htmlReportStyle = [
  'body{font-family:system-ui,sans-serif;margin:2rem;color:#1d1c1d;line-height:1.4}',
  `section.check{border-left:6px solid ${slackPassedColor};padding:0 1rem;margin:1.5rem 0}`,
  `section.check.failed{border-left-color:${slackFailedColor}}`,
  'dl{display:grid;grid-template-columns:max-content 1fr max-content 1fr;gap:.25rem 1rem}',
  'dt{font-weight:600}',
  'dd{margin:0}',
  'table{border-collapse:collapse;margin:.5rem 0}',
  'th,td{border:1px solid #ddd;padding:.25rem .5rem;text-align:left;vertical-align:top}',
  'pre{background:#f6f6f6;padding:.5rem;white-space:pre-wrap;word-break:break-all}',
].join('');

/** The characters HTML text and attribute values must not hold raw, with their entities. */
export const htmlEntities: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
]);

/** The report's last lines. */
export const htmlReportTail = '</body>\n</html>\n';
