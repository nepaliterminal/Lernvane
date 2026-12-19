// The public pages have no client bundle. Keep the scenery inline and script-free.
export const evening = `<div class="evening" aria-hidden="true">
<svg viewBox="0 0 600 108" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#211e35"/><stop offset=".24" stop-color="#794963"/><stop offset=".45" stop-color="#f4795b"/><stop offset=".66" stop-color="#ffc076"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#ffda8a"/><stop offset="1" stop-color="#ffaf56" stop-opacity="0"/></radialGradient>
<pattern id="homes" patternUnits="userSpaceOnUse" width="52" height="36">
<path fill="#30243e" d="M0 10h8V6h5V3h6v4h6v5h4V1h8v3h3v10h4V7h8v29H0z"/>
<path stroke="#fba270" d="M1 13h2m4 3h1m5-6h1m2 4h2m4-3h1m9-5h2m1 5h1m-6 5h2m14-4h3"/>
</pattern>
<linearGradient id="fade" x2="0" y2="1"><stop stop-color="#191824" stop-opacity="0"/><stop offset="1" stop-color="#191824"/></linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0h600v108H0z"/>
<ellipse fill="url(#glow)" cx="338" cy="53" rx="84" ry="52"/>
<circle cx="338" cy="55" r="19" fill="#ffedaf"/>
<path fill="#563658" d="M0 18h95v3h28v3h39v4h38v2H0zM600 8H486v4h-23v3h-34v4h-28v2h199z"/>
<path stroke="#ffab74" d="M205 46h48m-13-3h43m70 9h59m-122 6h43m74-25h56"/>
<path fill="#b15769" d="M0 44l83 8 43-11 60 12 27-6 31 12 35-6 32 6 14 6 38-5 21-10 15 3 32-12 38 14 26-9 52-9 53 6v65H0z"/>
<path fill="#593857" d="M0 68l62-19 46 5 39-3 54 14 32-5 38 9 29 1 23 6 29-5 62-14 44 3 77-22 65 16v54H0z"/>
<path fill="url(#homes)" d="M0 72h600v36H0z"/>
<g fill="#191824"><path d="M0 48h94v8h17v8h60v-7h23v12h35v12h42v27H0zM600 32h-75v16h-17v19h-62v-6h-21v14h-47v33h222zM180 43h12v14h-12z"/>
<path d="M411 22h3v60h-3zM401 25h23v2h-23zM402 31h21v2h-21z"/>
<path fill="none" stroke="#191824" d="M405 26Q465 61 560 6M419 32Q465 64 575 14M410 26q-12 37-36 55M416 32q-12 34-40 51M0 10q133 66 218 32M218 40v33m-6-30h12"/>
<path stroke="#e99468" stroke-width="3" d="M160 71h4m3 0h4m8 0h4m29 3h4m218-4h3m54 4h3m-9 0h3"/>
</g>
<path fill="url(#fade)" d="M0 78h600v30H0z"/>
</svg></div>`;

export const eveningStyle = `
:root{color-scheme:dark}
body{background:#191824;color:#f6f2fb;font-family:"Helvetica Neue",Arial,sans-serif}
.evening{overflow:hidden;background:#211e35}
.evening svg{display:block;width:100%;height:100%}
a,.secondary{color:#ffbc80}
.brand,h1,h2{font-family:inherit;font-weight:700;letter-spacing:-.045em}
.card{background:#252334;border-color:#454055;box-shadow:none;border-radius:14px}
p,.lede,.note,.card p,.plans p,footer{color:#c7bfd6}
.eyebrow{color:#ffbd88}
a:focus-visible,button:focus-visible,input:focus-visible{outline-color:#ffbc80}
`;
