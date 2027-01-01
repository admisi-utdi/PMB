const fs=require('node:fs');
const css=['styles/themes.css','src/app/fresh-digital.css','styles/themes-2027.css'].map(file=>fs.readFileSync(file,'utf8')).join('\n');
const blocks=[...css.matchAll(/\[data-theme="([^"]+)"\]\s*\{([^{}]+)\}/g)].filter(m=>m[2].includes('--color-primary:'));
const readTokens=block=>Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
const defaults=readTokens(css.match(/:root\s*\{([^{}]+)\}/)[1]);
const pairs=[];
for(const bg of ['surface','surface-alt','primary-soft'])for(const fg of ['on-surface','on-surface-muted','primary-strong','success','warning','danger'])pairs.push([`--color-${fg}`,`--color-${bg}`,4.5]);
pairs.push(['--color-on-primary','--color-primary',4.5],['--color-on-surface-inverse','--color-surface-inverse',4.5],['--button-primary-fg','--button-primary-bg',4.5],['--button-whatsapp-fg','--button-whatsapp-bg',4.5]);
function luminance(hex){const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
let failures=0,checks=0;
for(const block of blocks){const tokens={...defaults,...readTokens(block[2])};const resolve=key=>{const v=tokens[key];if(!v)throw Error(`Missing ${key} in ${block[1]}`);return v.startsWith('var(')?resolve(v.slice(4,-1)):v};for(const [fg,bg,min] of pairs){const a=luminance(resolve(fg)),b=luminance(resolve(bg));const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);checks++;if(ratio<min){console.error(`${block[1].trim()}: ${fg} / ${bg} = ${ratio.toFixed(2)}`);failures++}}}
console.log(`${checks} contrast checks; ${failures} failures`);process.exitCode=failures?1:0;
