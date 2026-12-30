const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const result = ts.transpileModule(fs.readFileSync('src/lib/landing-scholarships.ts', 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
});
const sandbox = {exports: {}};
vm.runInNewContext(result.outputText, sandbox);
const {scholarshipPackages, scholarshipOutcomes} = sandbox.exports;
const base = {id:'apply',nama:'KIP IF',aktif:true,gelombang_id:null,kode_prodi:'IF',program:'KIP',kelompok:'kip',hasil:'menunggu',sumber_pembiayaan:'kip',kelas:'reguler',cara_kuliah:'tatap_muka',jalur:'non_rpl',kategori_rpl:null};
const packages = [base,
 {...base,id:'pass',hasil:'lolos'}, {...base,id:'fallback',hasil:'tidak_lolos'},
 {...base,id:'draft',aktif:false}, {...base,id:'old-wave',gelombang_id:'old'},
 {...base,id:'other-prodi',kode_prodi:'SI',hasil:'lolos'},
 {...base,id:'other-mode',cara_kuliah:'hybrid',hasil:'tidak_lolos'},
 {...base,id:'other-program',program:'Other',hasil:'tidak_lolos'},
 {...base,id:'regular',kelompok:'kerjasama',sumber_pembiayaan:'mandiri',hasil:'langsung'},
 {...base,id:'subsidy',nama:'Subsidi',kelompok:'kerjasama',sumber_pembiayaan:'Beasiswa/Subsidi Kampus',hasil:'langsung'},
];
const ids = rows => Array.from(rows, r => r.id);
assert.deepEqual(ids(scholarshipPackages(packages,'now')), ['apply','subsidy']);
assert.equal(scholarshipPackages(packages,null).length,0);
assert.deepEqual(ids(scholarshipOutcomes(packages,base,'now')),['pass','fallback']);
const waves=[...packages,{...base,id:'special',gelombang_id:'now',hasil:'tidak_lolos'}];
assert.deepEqual(ids(scholarshipOutcomes(waves,base,'now')),['pass','special']);
assert.deepEqual(ids(scholarshipOutcomes(waves,base,'other')),['pass','fallback']);
assert.equal(scholarshipOutcomes(packages,{...base,program:''},'now').length,0);
assert.equal(scholarshipOutcomes(packages,{...base,hasil:'langsung'},'now').length,0);
console.log('PASS: paket aktif, gelombang, hasil KIP, prodi, program, dan cara belajar.');
