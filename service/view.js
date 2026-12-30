// Shared by the two standalone service pages. All styles and the mark stay local
// so the account window can render independently of the reader's origin.
export const serviceHead=`<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  :root {
    color-scheme:light dark;
    --canvas:#f6f8fc; --paper:#fff; --text:#19253c; --muted:#4d5c72; --border:#e7ebf2;
    --action:#365bd8; --danger:#ae392f;
  }
  @media (prefers-color-scheme:dark) {
    :root {
      --canvas:#111722; --paper:#1a2231; --text:#e6ebf5; --muted:#b8c3d7; --border:#2a3447;
      --action:#9bb4ff; --danger:#ffab92;
    }
  }
  *{box-sizing:border-box}
  body{background:var(--canvas);color:var(--text);font:1rem/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",system-ui,sans-serif;
    margin:0 auto;max-width:36rem;padding:clamp(1rem,10vh,6rem) 1rem 2rem;-webkit-font-smoothing:antialiased}
  main{background:var(--paper);padding:clamp(1.25rem,5vw,2.25rem);border:1px solid var(--border);border-radius:1.25rem;box-shadow:0 4px 14px #17233805}
  .brand{display:flex;align-items:center;gap:.6rem;font-size:1.125rem;letter-spacing:-.04em;font-weight:750}
  .brand span{color:var(--muted);font-size:.875rem;font-weight:500;letter-spacing:0}
  h1{font-size:1.6rem;letter-spacing:-.02em;line-height:1.4;margin:1.75rem 0 .75rem}
  p{color:var(--muted);margin:0 0 1.5rem}
  a{color:var(--action);text-decoration:none}
  a:hover{text-decoration:underline;text-underline-offset:.25em}
  button,.primary{font:inherit;cursor:pointer;text-align:center;background:var(--action);color:var(--paper);
    font-weight:600;display:block;border:0;border-radius:.75rem;padding:.75rem 1rem;width:100%}
  .primary:hover{text-decoration:none;filter:brightness(1.05)}
  :focus-visible{outline:2px solid var(--action);outline-offset:3px}
  button:disabled{cursor:progress;opacity:.6}
  summary,.return,.signout{font-size:.9375rem;color:var(--muted)}
  details,.return{border-top:1px solid var(--border);margin:1.25rem 0 0;padding-top:1.25rem}
  .return a,.signout a{color:inherit}
  .signout{margin:1rem 0;text-align:center}
  summary{cursor:pointer}
  details p{margin:1rem 0}
  #delete-cloud{background:transparent;color:var(--danger);border:1px solid var(--border)}
  ul{list-style:none;padding:0;margin:0}
  li{display:flex;flex-wrap:wrap;gap:.25rem 1.2rem;padding:.75rem 0;border-top:1px solid var(--border)}
  li a{display:flex;align-items:center;min-height:2.5rem}
  li:last-child{padding-bottom:0}
</style>`;

export const serviceBrand=`<div class="brand">
  <svg aria-hidden="true" viewBox="0 0 36 36" width="32" height="32">
    <rect width="36" height="36" rx="11" fill="#4167e9"/>
    <path d="M16 7h5l9 21h-6L16 7Z" fill="#b8cdff"/>
    <path d="m6 28 9-20a2 2 0 0 1 1.82-1.2H21L12 28Z" fill="white"/>
    <circle cx="18.7" cy="25.3" r="2.7" fill="white"/>
  </svg>AINEWS</div>`;
