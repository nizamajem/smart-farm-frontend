// Run against a local frontend; every API request is mocked.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    await page.addInitScript(() => localStorage.setItem('smartfarm_token','test-token'));
    const fixture = {
      id:2,name:'GH2',location:'Test',apiKey:'test',ownerId:1,relayLabels:[],
      growingMedium:'hydroponic',haEntities:null,haRelays:null,haMcbEntity:'switch.mcb',
      accessories:null,online:false,lastSeenAt:null,createdAt:new Date().toISOString(),latestReading:null,
    };
    let rejectSave=true;
    const writes=[];
    const pageErrors=[];
    page.on('pageerror',error=>{pageErrors.push(error.message);console.error('Browser:',error.message);});
    await page.route('**/*',async route=>{
      const request=route.request();
      const url=new URL(request.url());
      const path=url.pathname.replace(/^\/api/,'');
      if(url.pathname.startsWith('/api/')) {
        let body={};let status=200;
        if(path==='/auth/me') body={id:1,name:'Admin',email:'admin@test.invalid',role:'admin'};
        else if(path==='/devices/2') body=fixture;
        else if(path==='/devices/2/accessories' && request.method()==='GET') {status=503;body={message:'Status mocked as unavailable'};}
        else if(path==='/devices/2/accessories' && request.method()==='PATCH') {
          writes.push(request.postDataJSON());
          await new Promise(resolve=>setTimeout(resolve,150));
          if(rejectSave){status=400;body={message:'Entity switch.mcb untuk Pompa Air Utama sudah digunakan oleh MCB di GH2. Pilih entity lain.'};}
          else {fixture.accessories=request.postDataJSON();body=fixture.accessories;}
        }
        else if(path==='/home-assistant/states') body=['switch.mcb','switch.pump','switch.circulation','switch.valve'].map(entity_id=>({entity_id,state:'off',attributes:{friendly_name:entity_id}}));
        else if(path.endsWith('/readings')||path.endsWith('/commands')||path.includes('/relays')||path.endsWith('/relay-entities')) body=[];
        else if(path.endsWith('/nutrients/automatic')) body={source:'home_assistant',config:null,state:null,parameters:[],history:[]};
        else if(path.endsWith('/nutrients')) body={recipe:null,pumps:{},mix:null,phDose:null};
        else if(path.endsWith('/blower')) body={config:{enabled:false,temperatureOn:30,temperatureOff:28,humidityOn:80,humidityOff:70},state:{message:''}};
        else if(path.endsWith('/health')) body={status:'ok'};
        return route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
      }
      if(url.hostname==='localhost'||url.hostname==='127.0.0.1')return route.continue();
      return route.abort();
    });
    const base=process.env.FRONTEND_TEST_URL || 'http://localhost:3105';
    await page.goto(`${base}/devices/2`);
    await page.getByRole('tab',{name:'Pengaturan',exact:true}).click();
    const section=page.getByRole('region',{name:'Perlengkapan panel'});
    await section.locator('summary').click();
    const entity=section.getByRole('textbox',{name:'ID entity Pompa Air Utama entity',exact:true});
    await entity.fill('switch.mcb');
    const save=section.getByRole('button',{name:'Simpan pengaturan pompa & tandon'}).last();
    await save.click();
    await section.getByRole('alert').last().waitFor();
    await save.scrollIntoViewIfNeeded();
    assert.match(await section.getByRole('alert').last().innerText(),/belum tersimpan.*switch.mcb.*MCB/);
    const box=await section.getByRole('alert').last().boundingBox();
    assert.ok(box && box.y>=0 && box.y<800,'save error is visible near the button');
    assert.equal(await entity.inputValue(),'switch.mcb','failed saves preserve edits');
    rejectSave=false;
    await entity.fill('switch.pump');
    await save.click();
    await section.getByRole('status').filter({hasText:'sensor tersimpan.'}).last().waitFor();
    assert.equal(fixture.accessories.plugs[0].entity,'switch.pump');
    assert.equal(writes.length,2);
    await page.reload();
    await page.getByRole('tab',{name:'Pengaturan',exact:true}).click();
    await section.locator('summary').click();
    assert.equal(await entity.inputValue(),'switch.pump','saved mapping survives a page reload');
    assert.deepEqual(pageErrors,[]);
    console.log('PASS: visible save errors, retained edits, successful save and reload');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
