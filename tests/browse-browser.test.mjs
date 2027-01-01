// Local browser regression test, using a mock feed. Never creates hosted listings.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const ssrOnly=process.env.BROWSER_TEST_SSR_ONLY==='true';
const rows=[
  {id:'11111111-0000-4000-8000-000000000001',title:'Wanted garden carrots',city:'Entiat',postal_code:'98822',approximate_lat:47.9791,approximate_lng:-120.6233,category:'produce'},
  {id:'11111111-0000-4000-8000-000000000002',title:'Wanted seed potatoes',city:'Entiat',postal_code:'98822',approximate_lat:47.9791,approximate_lng:-120.6233,category:'produce'},
  {id:'11111111-0000-4000-8000-000000000003',title:'Wanted farm eggs',city:'Wenatchee',postal_code:'98801',approximate_lat:47.4315,approximate_lng:-120.345,category:'eggs',production_traits:['pasture_raised'],food_kind:'duck_eggs'}
].map(r=>({...r,seller_id:r.category==='eggs'?'b0000000-0000-4000-8000-000000000000':'a0000000-0000-4000-8000-000000000000',description:'Local browser test only',kind:'wanted',state:'WA',quantity:1,price_usd:null,price_unit:null,species:null,share_size:null,processing_date:null,butcher_rate:null,butcher_flat_fee:null,butcher_fee_scope:null,need_by:'2027-01-05',photo_path:null,created_at:'2026-12-30T12:00:00Z',expires_at:'2027-01-06T08:00:00Z',grower:'Local test',payment_methods:[],distance_miles:null}));
const saleRows=[
  {id:'11111111-0000-4000-8000-000000000004',title:'Mock farm eggs',payment_methods:['cash','venmo','zelle','paypal','cash','unrecognized']},
  {id:'11111111-0000-4000-8000-000000000005',title:'Mock farm eggs without preferences',payment_methods:[]}
].map(r=>({...rows[2],...r,kind:'sale',price_usd:6,price_unit:'dozen',need_by:null,photo_path:r.id+'/test.png'}));
const received=[];
const feed=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/rest/v1/bulletin_profiles'){
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({id:'a0000000-0000-4000-8000-000000000000',display_name:'Local test seller',city:'Entiat',state:'WA',payment_methods:['cash','check']}));return;
  }
  if(url.pathname==='/storage/v1/object/sign/bulletin-photos'){
    let raw='';for await(const chunk of req)raw+=chunk;
    const {paths}=JSON.parse(raw);
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(paths.map(path=>({path,signedURL:'/object/sign/bulletin-photos/'+path+'?token=local-test'}))));return;
  }
  if(url.pathname.startsWith('/storage/v1/object/sign/bulletin-photos/')){
    res.writeHead(200,{'Content-Type':'image/png'});res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64'));return;
  }
  if(url.pathname==='/rest/v1/bulletin_public_feed'){
    const seller=url.searchParams.get('seller_id')?.replace(/^eq\./,'');
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(url.searchParams.has('id')?[...rows,...saleRows].filter(r=>'eq.'+r.id===url.searchParams.get('id')):rows.filter(r=>!seller||r.seller_id===seller)));return;
  }
  if(url.pathname==='/rest/v1/bulletin_zip_centroids'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify([{latitude:47.9791,longitude:-120.6233}]));return;}
  if(url.pathname!=='/rest/v1/rpc/bulletin_search_feed_v4'){res.writeHead(404);res.end('{}');return;}
  let raw='';for await(const chunk of req)raw+=chunk;
  const f=JSON.parse(raw);received.push(f);
  const matched=(f.p_kind==='sale'?saleRows:rows).filter(r=>(!f.p_category||r.category===f.p_category)&&(!f.p_kind||r.kind===f.p_kind)&&(!f.p_food_kind||r.food_kind===f.p_food_kind)&&(!f.p_traits||f.p_traits.every(t=>(r.production_traits??[]).includes(t)))&&(!f.p_query||r.title.toLowerCase().includes(f.p_query.toLowerCase()))&&(!f.p_state||r.state===f.p_state)&&(!f.p_zip||f.p_radius===0||f.p_radius>=40||f.p_zip===r.postal_code)).map(r=>({...r,distance_miles:f.p_zip?(f.p_zip===r.postal_code?0:39):null}));
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(matched));
});
feed.listen(0,'127.0.0.1');await once(feed,'listening');
const appPort=Number(process.env.TEST_APP_PORT||37881), base='http://127.0.0.1:'+appPort;
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(appPort)],{env:{...process.env,BULLETIN_PUBLIC_FEED_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+feed.address().port,NEXT_PUBLIC_SUPABASE_ANON_KEY:'local-test-key',NEXT_PUBLIC_BULLETIN_ACCOUNTS_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
let log='';app.stdout.on('data',d=>log+=d);app.stderr.on('data',d=>log+=d);
let browser;
try{
  for(let i=0;i<20;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(2000)})).ok)break;}catch{}await new Promise(r=>setTimeout(r,300));if(i===19)throw Error('App failed to start: '+log);}
  const html=await (await fetch(base+'/?view=map')).text();
  assert.ok(html.includes('3 listings near 2 nearby ZIP areas')&&html.includes('Wanted farm eggs'),'Server rendered ZIP clusters and listing links');
  const nearby=await (await fetch(base+'/?view=map&zip=98822&radius=5')).text();
  assert.ok(nearby.includes('2 listings near ZIP 98822')&&!nearby.includes('Wanted farm eggs'),'Radius-filtered map');
  assert.ok(received.some(f=>f.p_zip==='98822'&&f.p_radius===5&&f.p_sort==='nearest'));
  const seller=await (await fetch(base+'/seller/a0000000-0000-4000-8000-000000000000')).text();
  assert.ok(seller.includes('Local test seller')&&seller.includes('Wanted garden carrots')&&seller.includes('Preferred payment methods')&&!seller.includes('Wanted farm eggs'),'Seller inventory and payment preferences');
  const saleGrid=await (await fetch(base+'/?kind=sale')).text();
  assert.ok(saleGrid.includes('Mock farm eggs')&&saleGrid.includes('Cash, Venmo +2'),'Sale cards include compact payment preferences');
  const saleDetail=await (await fetch(base+'/listing/'+saleRows[0].id)).text();
  assert.ok(saleDetail.includes('Preferred payment methods')&&saleDetail.includes('Cash')&&saleDetail.includes('Venmo')&&saleDetail.includes('Zelle')&&saleDetail.includes('PayPal'),'Sale detail renders full preference labels');
  const noMethods=await (await fetch(base+'/listing/'+saleRows[1].id)).text();
  assert.ok(noMethods.includes('Ask the seller'),'Sale detail without payment preferences has a useful fallback');
  console.log('Server-rendered map, ZIP filter, seller inventory and payment preference checks passed.');
  if(!ssrOnly){
  const playwright=await import(process.env.PLAYWRIGHT_MODULE||'playwright');const chromium=playwright.chromium??playwright.default?.chromium;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
    const page=await browser.newPage({viewport});page.setDefaultTimeout(12000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/?zip=98822&radius=40',{timeout:15000});
    await page.getByRole('link',{name:/Wanted garden carrots/}).waitFor();
    await page.getByRole('button',{name:'Map',exact:true}).click();
    const map=page.getByRole('region',{name:'Approximate listing map'});
    await map.waitFor();
    assert.equal(await map.getByRole('button',{name:'2 listings near ZIP 98822'}).count(),1);
    await map.getByRole('button',{name:'2 listings near ZIP 98822'}).click();
    assert.equal(await map.getByRole('link',{name:/Wanted farm eggs/}).count(),0);
    assert.equal(await map.getByRole('link',{name:/Wanted garden carrots/}).count(),1);
    await map.getByRole('button',{name:'Show all'}).click();
    await map.getByRole('link',{name:/Wanted farm eggs/}).waitFor();
    await page.getByRole('textbox',{name:'Search ZIP code'}).fill('98822');
    await page.getByRole('combobox',{name:'Within'}).selectOption('5');
    await page.getByRole('button',{name:'Apply',exact:true}).click();
    await page.waitForURL(/zip=98822.*radius=5.*view=map/);
    await map.getByText('Search area',{exact:true}).waitFor();
    assert.equal(await map.getByRole('link',{name:/Wanted farm eggs/}).count(),0);
    await map.getByRole('button',{name:'Show nationwide'}).click();
    await map.getByText('United States',{exact:true}).waitFor();
    const width=await page.evaluate(()=>({screen:document.documentElement.clientWidth,body:document.documentElement.scrollWidth}));
    assert.ok(width.body<=width.screen+2,JSON.stringify(width));
    assert.deepEqual(errors,[]);
    if(process.env.TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.TEST_SCREENSHOT_DIR+'/map-'+viewport.width+'.png',fullPage:true});
    await page.goto(base+'/?kind=sale');
    const saleCard=page.getByRole('link',{name:/Mock farm eggs/}).filter({hasText:'Payment: Cash, Venmo +2'});
    await saleCard.waitFor();
    assert.ok(await page.getByText('Ask seller',{exact:false}).count()>0);
    await saleCard.click();
    const preferences=page.getByRole('region',{name:'Preferred payment methods'});
    await preferences.waitFor();
    assert.deepEqual(await preferences.getByRole('listitem').allTextContents(),['Cash','Venmo','Zelle','PayPal']);
    assert.equal(await preferences.getByRole('button').count(),0);
    assert.equal(await preferences.getByRole('link').count(),0);
    assert.ok(await preferences.getByText(/Arrange payment directly/).isVisible());
    const paymentWidth=await page.evaluate(()=>({screen:document.documentElement.clientWidth,body:document.documentElement.scrollWidth}));
    assert.ok(paymentWidth.body<=paymentWidth.screen+2,JSON.stringify(paymentWidth));
    await page.goto(base+'/listing/'+saleRows[1].id);
    await page.getByRole('region',{name:'Preferred payment methods'}).getByText('Ask the seller',{exact:true}).waitFor();
    await page.goto(base+'/listing/'+rows[0].id);
    await page.getByRole('heading',{name:'Wanted garden carrots'}).waitFor();
    assert.equal(await page.getByRole('region',{name:'Preferred payment methods'}).count(),0);
    // Exercise independent seller and buyer workflows in the same two viewports.
    await page.goto(base+'/post');
    await page.getByText('Help me write my listing',{exact:true}).click();
    const notes=page.getByLabel('Tell us what you are selling or looking for');
    await notes.fill('I have six 8-week-old Idaho Pasture Pig piglets in Entiat, $150 each. Feeder pigs.');
    await page.getByRole('button',{name:'Create draft on device'}).click();
    await page.getByRole('heading',{name:'Review this suggestion'}).waitFor();
    await page.getByLabel('Add any missing details').fill('State: WA. ZIP: 98822.');
    await page.getByRole('button',{name:'Update draft',exact:true}).click();
    await page.getByRole('heading',{name:'Review this suggestion'}).waitFor();
    await page.getByRole('button',{name:'Use draft and review'}).click();
    assert.equal(await page.getByRole('combobox',{name:/Category/}).inputValue(),'livestock');
    assert.equal(await page.getByRole('combobox',{name:/Farm animal/}).inputValue(),'pig');
    assert.equal(await page.getByLabel('Breed',{exact:true}).inputValue(),'Idaho Pasture Pig');
    assert.equal(await page.getByLabel('Quantity available',{exact:true}).inputValue(),'6');
    assert.equal(await page.getByLabel('Price ($)',{exact:true}).inputValue(),'150');
    assert.equal(await page.getByLabel('ZIP code',{exact:true}).inputValue(),'98822');
    await notes.fill('Goldendoodle puppies for sale for $300 each.');
    await page.getByRole('button',{name:'Create draft on device'}).click();
    assert.equal(await page.getByRole('heading',{name:'Review this suggestion'}).count(),0);
    assert.ok(await page.getByText(/companion animals|restricted/i).count()>0);
    // Switching between meat species must not allow invalid share sizes or poultry.
    await page.getByRole('combobox',{name:/Category/}).selectOption('meat');
    const shares=page.getByRole('combobox',{name:/Share size/});
    await shares.selectOption('quarter');
    await page.getByRole('combobox',{name:/Farm animal/}).selectOption('pig');
    assert.equal(await shares.inputValue(),'whole');
    assert.equal(await shares.locator('option[value="quarter"]').count(),0);
    assert.equal(await page.getByRole('combobox',{name:/Farm animal/}).locator('option[value="chicken"]').count(),0);
    await page.getByRole('combobox',{name:/Per lb of/}).selectOption('lb_live');
    assert.ok(await page.getByText('Estimated butcher fees (optional)',{exact:true}).isVisible());
    // Wanted listings must have a date, but do not require a photo or price.
    await page.getByRole('button',{name:'Wanted / ISO',exact:true}).click();
    assert.equal(await page.locator('input[type="date"]').getAttribute('required'),'');
    assert.ok(await page.locator('input[type="date"]').getAttribute('min'));
    assert.ok(await page.locator('input[type="date"]').getAttribute('max'));
    assert.equal(await page.getByLabel('Price ($)',{exact:true}).count(),0);
    assert.equal(await page.locator('input[type="file"]').getAttribute('required'),null);
    // No actual upload, auth, listing creation or publication takes place.
    let size=await page.evaluate(()=>({screen:document.documentElement.clientWidth,body:document.documentElement.scrollWidth}));
    assert.ok(size.body<=size.screen+2,JSON.stringify(size));
    await page.goto(base);
    await page.getByRole('link',{name:'Meat Shares',exact:true}).waitFor();
    assert.equal(await page.getByText('Meat share calculator',{exact:true}).count(),0);
    await page.getByRole('link',{name:'Meat Shares',exact:true}).click();
    await page.waitForURL(/\/c\/meat/);
    await page.locator('#share-calculator > summary').click();
    assert.ok(await page.getByRole('heading',{name:'Meat share calculator'}).isVisible());
    assert.ok(await page.getByRole('heading',{name:'Meat Shares',exact:true}).isVisible());
    await page.getByRole('button',{name:'Try an example'}).click();
    await page.getByText('$571.00',{exact:true}).waitFor();
    assert.ok(await page.getByText('$450.00',{exact:true}).isVisible());
    assert.ok(await page.getByText('$81.00',{exact:true}).isVisible());
    assert.ok(await page.getByText('90 lb',{exact:true}).isVisible());
    await page.getByLabel('Processing fee ($/lb hanging)',{exact:true}).fill('');
    assert.ok(await page.getByText('Known costs only',{exact:true}).isVisible());
    assert.ok(await page.getByText('Awaiting fees',{exact:true}).isVisible());
    size=await page.evaluate(()=>({screen:document.documentElement.clientWidth,body:document.documentElement.scrollWidth}));
    assert.ok(size.body<=size.screen+2,JSON.stringify(size));
    assert.deepEqual(errors,[]);
    await page.goto(base+'/c/eggs');
    await page.getByRole('button',{name:'≡ Filter'}).click();
    await page.getByLabel('Pasture-raised',{exact:true}).check();
    await page.getByRole('button',{name:'Apply filters'}).click();
    await page.waitForURL(/traits=pasture_raised/);
    await page.getByRole('link',{name:/Wanted farm eggs/}).waitFor();
    await page.getByRole('link',{name:'Wanted / ISO',exact:true}).click();
    await page.waitForURL(/kind=wanted/);
    await page.getByRole('link',{name:'+ Post a request',exact:true}).click();
    await page.waitForURL(/\/post\?kind=wanted/);
    assert.equal(await page.getByRole('button',{name:'Wanted / ISO',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByRole('combobox',{name:'Category',exact:true}).inputValue(),'eggs');
    await page.goto(base+'/c/livestock');
    const animalFilters=page.getByRole('group',{name:'Animal',exact:true});
    await animalFilters.getByRole('link',{name:'Turkeys',exact:true}).waitFor();
    assert.deepEqual(await animalFilters.getByRole('link').allTextContents(),['All animals','Cattle','Pigs','Sheep','Goats','Chickens','Ducks','Geese','Turkeys']);
    const purposeFilters=page.getByRole('group',{name:'Purpose',exact:true});
    await purposeFilters.getByRole('link',{name:'Other agricultural purpose',exact:true}).waitFor();
    assert.deepEqual(await purposeFilters.getByRole('link').allTextContents(),['All purposes','Breeding','Feeder / meat animal','Fair / youth project','Other agricultural purpose']);
    assert.equal(await page.getByRole('link',{name:'Fair pigs',exact:true}).count(),0);
    await animalFilters.getByRole('link',{name:'Cattle',exact:true}).click();
    await page.waitForURL(/species=cattle/);
    await purposeFilters.getByRole('link',{name:'Breeding',exact:true}).click();
    await page.waitForURL(/species=cattle.*purpose=breeding/);
    await animalFilters.getByRole('link',{name:'Goats',exact:true}).click();
    await page.waitForURL(/species=goat.*purpose=breeding/);
    await purposeFilters.getByRole('link',{name:'All purposes',exact:true}).click();
    await page.waitForURL(url=>url.searchParams.get('species')==='goat'&&!url.searchParams.has('purpose'));
    await animalFilters.getByRole('link',{name:'Pigs',exact:true}).click();
    await page.waitForURL(/species=pig/);
    await purposeFilters.getByRole('link',{name:'Fair / youth project',exact:true}).click();
    await page.waitForURL(/species=pig.*purpose=fair_project/);
    await page.getByRole('link',{name:'+ Post livestock',exact:true}).click();
    await page.waitForURL(/post\?category=livestock.*species=pig.*purpose=fair_project/);
    assert.equal(await page.getByRole('combobox',{name:/Farm animal/}).inputValue(),'pig');
    assert.equal(await page.getByRole('combobox',{name:/Purpose/}).inputValue(),'fair_project');
    await page.getByRole('combobox',{name:/^Sex/}).selectOption('barrow');
    assert.equal(await page.getByRole('combobox',{name:'Per',exact:true}).inputValue(),'head');
    assert.equal(await page.getByRole('combobox',{name:/Category/}).locator('option[value="dairy"]').count(),0);
    await page.goto(base+'/c/eggs');
    await page.getByRole('link',{name:'Duck eggs',exact:true}).click();
    await page.waitForURL(/food=duck_eggs/);
    await page.getByRole('link',{name:'+ Post eggs',exact:true}).click();
    assert.equal(await page.getByRole('combobox',{name:/Type of eggs/}).inputValue(),'duck_eggs');
    assert.equal(await page.getByRole('combobox',{name:'Per',exact:true}).inputValue(),'dozen');
    await page.goto(base+'/c/baked');
    await page.getByRole('link',{name:'Bread & sourdough',exact:true}).click();
    await page.waitForURL(/food=bread/);
    await page.getByRole('link',{name:'+ Post baked goods',exact:true}).click();
    assert.equal(await page.getByRole('combobox',{name:/Type of baked goods/}).inputValue(),'bread');
    await page.getByRole('combobox',{name:'Per',exact:true}).selectOption('loaf');
    await page.getByLabel('Ingredients / allergen notes').fill('Contains wheat');
    await page.goto(base);
    assert.equal(await page.getByRole('link',{name:'Dairy',exact:true}).count(),0);
    await page.close();
  }
  assert.ok(received.some(f=>f.p_zip==='98822'&&f.p_radius===5&&f.p_sort==='nearest'));
  console.log('Mobile and desktop browsing, ZIP search, map clusters, seller drafting, livestock/share controls, wanted date and calculator passed.');
  }
}finally{await browser?.close();app.kill();feed.close();}
