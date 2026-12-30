const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const origin = new URL(process.env.PMB_QA_URL || 'http://127.0.0.1:3388').origin;
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname));

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const period = {id:id(1),nama:'PMB Uji',status:'rancangan',semester_masuk:'ganjil',
  mulai:'2027-01-01',selesai:'2027-10-30',tahun_akademik_mulai:2027};
const admin = {id:id(3),email:'admin@fixture.invalid',nama:'Admin Uji',peran:'admin',aktif:true,
  app_metadata:{},user_metadata:{full_name:'Admin Uji'},aud:'authenticated',created_at:'2025-01-01T00:00:00Z'};
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:admin.id,aud:'authenticated',role:'authenticated',exp:4102444800})+'.fixture';
const session = {access_token:token,refresh_token:'fixture',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:admin};
const tables = {pengguna:[admin],konfigurasi_pmb:[period,{...period,id:id(2),status:'terbit'}]};
const cors = {'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};

async function check(browser,width) {
  const mobile = width < 500;
  const ctx = await browser.newContext({viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+encode(session),url:origin}]);
  await ctx.route('**/*',route=>{
    const req = route.request(), url = new URL(req.url());
    if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    const rows = tables[url.pathname.split('/').at(-1)] ?? [];
    const json = url.pathname.startsWith('/auth/') ? admin : req.headers().accept?.includes('vnd.pgrst.object') ? (rows[0]??null) : rows;
    return route.fulfill({headers:cors,json});
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',async dlg=>{errors.push(dlg.type());await dlg.dismiss()});
  const button = name=>page.getByRole('button',{name,exact:true});
  const focused = locator=>locator.evaluate(el=>document.activeElement===el);
  const bg = locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
  async function dialog(title,first) {
    const modal = page.getByRole('dialog',{name:title,exact:true});
    await modal.waitFor();
    assert.equal(await modal.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(8px)');
    assert.ok(await focused(button(first)),title+' fokus');
    assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().width<=innerWidth));
    return modal;
  }

  await page.goto(origin+'/admin');
  await page.locator('#tab-pmb-informasi').click();
  if(width===320)await page.evaluate(()=>Object.assign(document.documentElement.dataset,{theme:'utdi',mode:'dark'}));
  const edit = button('Edit'), save = button('Simpan'), cancel = button('Batal edit');
  const year = page.locator('.v2-periode-form input[type=number]').first();
  assert.ok(await save.isDisabled());
  const disabled = await bg(save);
  await edit.click();
  await year.fill('2028');
  assert.ok(await save.isEnabled());
  assert.notEqual(await bg(save),disabled);
  assert.notEqual(await bg(save),await bg(cancel));
  await cancel.click();
  const warning = await dialog('Batalkan perubahan?','Lanjut edit');
  assert.notEqual(await bg(button('Buang perubahan')),await bg(button('Lanjut edit')));
  if(process.env.PMB_QA_DIR)await page.screenshot({path:path.join(process.env.PMB_QA_DIR,'hierarki-'+width+'.png')});
  await page.keyboard.press('Tab');
  assert.ok(await focused(button('Buang perubahan')));
  assert.notEqual(await button('Buang perubahan').evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  await page.keyboard.press('Escape');
  await warning.waitFor({state:'hidden'});
  assert.ok(await focused(cancel));
  assert.equal(await year.inputValue(),'2028');
  await year.fill('1999');
  await year.evaluate(el=>el.reportValidity());
  await dialog('Periksa isian formulir','Mengerti');
  await button('Mengerti').click();
  await page.waitForFunction(()=>document.activeElement?.matches('.v2-periode-form input[type=number]'));
  await year.fill('2028');
  const select = page.locator('.v2-toolbar select').first();
  await select.selectOption(id(2));
  await dialog('Pindah periode?','Lanjut edit');
  await button('Lanjut edit').click();
  assert.equal(await select.inputValue(),id(1));
  assert.equal(await year.inputValue(),'2028');
  await select.selectOption(id(2));
  await button('Buang dan pindah').click();
  await page.waitForFunction(next=>document.querySelector('.v2-toolbar select')?.value===next&&
    document.querySelector('.v2-periode-form input[type=number]')?.disabled,id(2));
  assert.equal(await year.inputValue(),'2027');
  await select.selectOption(id(1));
  await edit.click();
  await year.fill('2029');
  await cancel.click();
  await button('Buang perubahan').click();
  await edit.waitFor();
  assert.equal(await year.inputValue(),'2027');
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('Hierarki, blur, fokus, validasi dan perpindahan periode OK',width);
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try {for(const width of [1366,390,320])await check(browser,width)}
  finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
