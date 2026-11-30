export function createNonce(random: () => number = Math.random): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let i = 0; i < 32; i++) nonce += chars.charAt(Math.floor(random() * chars.length));
  return nonce;
}

export function buildCsp(cspSource: string, nonce: string): string {
  return [
    "default-src 'none'",
    `img-src ${cspSource} data:`,
    `style-src ${cspSource}`,
    `script-src 'nonce-${nonce}'`,
    `font-src ${cspSource}`,
  ].join('; ');
}

export interface HtmlOptions {
  cspSource: string;
  nonce: string;
  bridgeSrc: string;
  rendererSrc: string;
}

/** Static HTML shell. Board content is never embedded; it arrives via `update` messages. */
export function buildHtml({ cspSource, nonce, bridgeSrc, rendererSrc }: HtmlOptions): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${buildCsp(cspSource, nonce)}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Boardy</title>
</head>
<body>
<div id="boardy-root"></div>
<script nonce="${nonce}" src="${rendererSrc}"></script>
<script nonce="${nonce}" src="${bridgeSrc}"></script>
</body>
</html>`;
}
