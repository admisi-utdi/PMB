const fs=require('node:fs'),assert=require('node:assert/strict');
const home=fs.readFileSync('.next/server/app/index.html','utf8');
assert.equal((home.match(/<h1[\s>]/g)||[]).length,1,'One homepage h1');
assert.match(home,/<link rel="canonical" href="https:\/\//);
assert.match(home,/<meta property="og:image"/);
assert.match(home,/<meta name="description"/);
const schemas=[...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
assert(schemas.some(s=>s['@type']==='EducationalOrganization'));
const faq=schemas.find(s=>s['@type']==='FAQPage');assert.equal(faq.mainEntity.length,12);
for(const route of ['admin','operator','calon','masuk']){const html=fs.readFileSync(`.next/server/app/${route}.html`,'utf8');assert.match(html,/<meta name="robots" content="noindex, nofollow"/)}
console.log('PASS: canonical, metadata, OG image, one H1, organization + 12 FAQ entries, private routes noindex.');
