// Local-only simulated account lifecycle. No email, SMS, hosted login or hosted listing writes.
// Build with NEXT_PUBLIC_BULLETIN_ACCOUNTS_ENABLED=true NEXT_PUBLIC_SUPABASE_URL=https://bulletin-test.invalid
// NEXT_PUBLIC_SUPABASE_ANON_KEY=local-mock-key, NEXT_PUBLIC_BULLETIN_EMAIL_CODE_ENABLED=false,
// NEXT_PUBLIC_BULLETIN_AI_ENABLED=true for the optional UI-only AI response mocks.
// BULLETIN_PUBLIC_FEED_ENABLED=false. Use PLAYWRIGHT_MODULE and CHROMIUM_PATH if needed.
import assert from 'node:assert/strict';
import {guidedDraft} from '../src/lib/guided-draft.ts';
import {reviewAiDraft} from '../src/lib/ai-draft-review.ts';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:37882',backend='https://bulletin-test.invalid';
const id='11111111-1111-4111-8111-111111111111';
const neighbor='22222222-2222-4222-8222-222222222222',savedId='33333333-3333-4333-8333-333333333333',threadId='44444444-4444-4444-8444-444444444444';
const tokenHash='local_mock_token_only_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const jwt=(uid)=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:uid,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'LOCAL_TEST_SIGNATURE'].join('.');
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','37882'],{env:{...process.env,BULLETIN_PUBLIC_FEED_ENABLED:'false',NEXT_PUBLIC_BULLETIN_ACCOUNTS_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:backend,NEXT_PUBLIC_SUPABASE_ANON_KEY:'local-mock-key'},stdio:['ignore','pipe','pipe']});
let output='';app.stdout.on('data',d=>output+=d);app.stderr.on('data',d=>output+=d);
let browser;
try{
  for(let i=0;i<25;i++){try{if((await fetch(base,{signal:AbortSignal.timeout(2000)})).ok)break;}catch{}await new Promise(r=>setTimeout(r,300));if(i===24)throw Error(output);}
  const pw=await import(process.env.PLAYWRIGHT_MODULE||'playwright');const chromium=pw.chromium??pw.default?.chromium;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
    const context=await browser.newContext({viewport});
    const user={id,aud:'authenticated',role:'authenticated',email:'local-test@example.invalid',phone:'',email_confirmed_at:'2026-12-30T00:00:00Z',created_at:'2026-12-30T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{}};
    const session=()=>({access_token:jwt(id),refresh_token:'LOCAL_MOCK_REFRESH_ONLY',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user});
    let profile=null,moderator=false,draftRequests=0;const listings=[],received=[],unexpected=[],photos=new Map(),history=[];
    const savedRows=[{listing_id:savedId}],savedListing={id:savedId,title:'Local-only saved seedling listing',city:'Entiat',category:'produce'};
    const messages=[{id:randomUUID(),sender_id:neighbor,body:'Mock neighbor asks about pickup.',created_at:new Date(Date.now()-10000).toISOString()}];
    const thread={id:threadId,listing_id:savedId,listing_title:'Local-only seedling conversation',buyer_id:neighbor,seller_id:id,unread:1,muted:false,last_activity:messages[0].created_at};
    const tinyPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNImJgERwzEcQAnEhUxr9Z0UwAAAABJRU5ErkJggg==','base64');
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),method=req.method();
      if(url.origin===base&&url.pathname==='/api/seller-draft'){
        assert.ok(req.headers().authorization.startsWith('Bearer '));
        draftRequests++;
        const input=req.postDataJSON().notes;
        if(input==='Five newborn piglets available. Ready in two months. $100 each.'){
          const result=reviewAiDraft(input,{...guidedDraft(input),title:'Piglets for Sale',description:'Five newborn piglets available. Ready in two months.',quantity:null,questions:['How many are available?']});
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
        }
        assert.equal(req.postDataJSON().notes,'Two 4-month-old lambs for sale, $150 each. Pickup in Entiat, WA 98822.');
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({allowed:true,reason:'',title:'Young lambs available',description:'Two 4-month-old lambs available.',category:'livestock',kind:'sale',species:'sheep',share_size:null,quantity:2,price_usd:150,price_unit:'each',city:'Entiat',state:'WA',postal_code:'98822',livestock_breed:null,livestock_age:'4-month-old',livestock_sex:null,livestock_purpose:null,food_kind:null,questions:[]})});
      }
      if(url.origin===base&&url.pathname==='/api/seller-reply'){
        assert.ok(req.headers().authorization.startsWith('Bearer '));
        assert.deepEqual(req.postDataJSON(),{thread:threadId,notes:'I can discuss Saturday morning pickup.'});
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({reply:'Thanks for reaching out! Saturday morning may work for pickup.'})});
      }
      if(url.origin===base)return route.continue();
      if(url.origin!==backend){unexpected.push(url.origin);return route.abort();}
      const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','Content-Type':'application/json'};
      const reply=(value,status=200)=>route.fulfill({status,headers,body:JSON.stringify(value)});
      if(method==='OPTIONS')return route.fulfill({status:204,headers});
      let body=null;try{body=req.postDataJSON();}catch{}
      const path=url.pathname;received.push({path,method,body});
      if(path==='/auth/v1/otp'){
        if(body?.phone){
          assert.equal(body.create_user,false,'Phone sign-in must never create accounts');
          assert.equal(body.channel,'sms');
          if(body.phone!=='+15095550123'||!user.phone_confirmed_at)return reply({message:'Unknown mock phone'},400);
        }
        return reply({});
      }
      if(path==='/auth/v1/verify'){
        if(body?.type==='email'&&body.token_hash===tokenHash)return reply(session());
        if(body?.type==='sms'&&body.token==='654321'&&body.phone==='+15095550123'&&user.phone_confirmed_at)return reply(session());
        if(body?.type==='phone_change'&&body.token==='123456'&&body.phone==='+15095550123'){user.phone=body.phone.slice(1);user.phone_confirmed_at=new Date().toISOString();return reply(session());}
        return reply({message:'Invalid mock verification'},400);
      }
      if(path==='/auth/v1/user'&&method==='GET')return reply(user);
      if(path==='/auth/v1/user'&&method==='PUT'){assert.equal(body.phone,'+15095550123');return reply(user);}
      if(path==='/auth/v1/logout')return route.fulfill({status:204,headers});
      if(path==='/rest/v1/bulletin_profiles'){
        if(method==='GET')return reply(profile?[profile]:[]);
        if(method==='POST'){profile=body;return reply({},201);}
        if(method==='PATCH'){profile={...profile,...body};return reply({});}
      }
      if(path==='/rest/v1/bulletin_saved'){
        if(method==='GET')return reply(savedRows);
        if(method==='DELETE'){assert.equal(url.searchParams.get('user_id'),'eq.'+id);assert.equal(url.searchParams.get('listing_id'),'eq.'+savedId);savedRows.splice(0);return reply(null);}
      }
      if(path==='/rest/v1/bulletin_public_feed')return reply([savedListing]);
      if(path==='/rest/v1/rpc/bulletin_inbox')return reply(body.p_thread===null||body.p_thread===threadId?[thread]:[]);
      if(path==='/rest/v1/bulletin_messages'&&method==='GET'){assert.equal(url.searchParams.get('thread_id'),'eq.'+threadId);return reply([...messages].reverse().slice(0,Number(url.searchParams.get('limit')??101)));}
      if(path==='/rest/v1/rpc/bulletin_mark_thread_read'){assert.equal(body.p_thread,threadId);assert.equal(body.p_message,messages.at(-1).id);thread.unread=0;return reply(null);}
      if(path==='/rest/v1/rpc/bulletin_send_message'){assert.equal(body.p_thread,threadId);messages.push({id:randomUUID(),sender_id:id,body:body.p_body,created_at:new Date().toISOString()});thread.last_activity=messages.at(-1).created_at;return reply(null);}
      if(path==='/rest/v1/rpc/bulletin_block_thread'){assert.equal(body.p_thread,threadId);thread.blocked_by_me=body.p_blocked;thread.messaging_unavailable=body.p_blocked;return reply(null);}
      if(path==='/rest/v1/rpc/bulletin_mute_thread'){assert.equal(body.p_thread,threadId);thread.muted=body.p_muted;return reply(null);}
      if(path==='/rest/v1/rpc/bulletin_my_account_actions')return reply([]);
      if(path==='/rest/v1/rpc/bulletin_is_moderator')return reply(moderator);
      if(path.startsWith('/storage/v1/object/bulletin-photos/')&&method==='POST'){
        const key=path.slice('/storage/v1/object/bulletin-photos/'.length),bytes=req.postDataBuffer();
        const riff=bytes.indexOf('RIFF');assert.ok(riff>=0);assert.equal(bytes.subarray(riff+8,riff+12).toString(),'WEBP');
        const image=bytes.subarray(riff,riff+8+bytes.readUInt32LE(riff+4));
        assert.ok(key.startsWith(id+'/')&&key.endsWith('.webp'));photos.set(key,image);return reply({Key:'bulletin-photos/'+key});
      }
      if(path==='/storage/v1/object/sign/bulletin-photos'&&method==='POST')return reply(body.paths.map(key=>({path:key,signedURL:'/object/sign/bulletin-photos/'+key+'?token=local-only'})));
      if(path.startsWith('/storage/v1/object/sign/bulletin-photos/')&&method==='GET'){
        const key=path.slice('/storage/v1/object/sign/bulletin-photos/'.length);assert.ok(photos.has(key));
        return route.fulfill({status:200,headers:{...headers,'Content-Type':'image/webp'},body:photos.get(key)});
      }
      if(path==='/rest/v1/rpc/bulletin_moderation_queue')return reply(listings.filter(l=>l.status==='pending').map(l=>({...l,display_name:profile?.display_name,reports:[]})));
      if(path==='/rest/v1/rpc/bulletin_moderation_history')return reply(history);
      if(path==='/rest/v1/rpc/bulletin_moderate_listing_versioned'){
        const row=listings.find(l=>l.id===body.p_id);assert.ok(moderator&&row&&row.content_revision===body.p_revision);
        const before=row.status;assert.equal(body.p_action,'approve');row.status='active';row.content_revision=randomUUID();
        history.push({id:randomUUID(),title:row.title,action:body.p_action,reason:body.p_reason,before_status:before,after_status:row.status,created_at:new Date().toISOString()});return reply(null);
      }
      if(path==='/rest/v1/rpc/bulletin_edit_listing'){
        const row=listings.find(l=>l.id===body.p_id);assert.ok(row&&row.content_revision===body.p_revision);assert.ok(!Object.hasOwn(body.p_changes,'id')&&!Object.hasOwn(body.p_changes,'category')&&!Object.hasOwn(body.p_changes,'need_by')&&!Object.hasOwn(body.p_changes,'seller_id'));
        Object.assign(row,body.p_changes,{status:'pending',content_revision:randomUUID()});return reply(null);
      }
      if(path==='/rest/v1/bulletin_listings'){
        if(method==='GET'){const filter=url.searchParams.get('id')?.replace(/^eq\./,'');return reply(listings.filter(l=>!filter||l.id===filter));}
        if(method==='POST'){listings.push({...body,status:'pending',quantity:body.quantity,content_revision:randomUUID(),created_at:new Date().toISOString(),expires_at:new Date(Date.now()+3*86400000).toISOString(),last_refreshed_at:new Date().toISOString()});return reply({},201);}
      }
      if(path==='/rest/v1/rpc/bulletin_change_need_by'){
        const listing=listings.find(l=>l.id===body.p_id);assert.ok(listing);listing.need_by=body.p_need_by;return reply(null);
      }
      if(path==='/rest/v1/rpc/bulletin_manage_listing'){
        const listing=listings.find(l=>l.id===body.p_id);assert.ok(listing);if(body.p_action==='sold')listing.status='sold';return reply(null);
      }
      unexpected.push(method+' '+path);return reply({message:'Unexpected mock request'},404);
    });
    const page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/account');
    await page.getByRole('heading',{name:'Sign in or create an account'}).waitFor();
    await page.getByLabel('Email address',{exact:true}).fill(user.email);
    await page.getByRole('button',{name:'Send sign-in email'}).click();
    await page.getByRole('heading',{name:'Check your email'}).waitFor();
    assert.ok(await page.getByRole('button',{name:/Resend in/}).isDisabled());
    await page.getByLabel('Paste your copied sign-in link').waitFor();
    await page.getByLabel('Paste your copied sign-in link').fill('https://elsewhere.invalid/auth/v1/verify?token='+tokenHash+'&type=magiclink');
    await page.getByRole('button',{name:'Finish sign-in here'}).click();
    await page.getByText('Use the original, unused Bulletin sign-in link',{exact:false}).waitFor();
    assert.equal(received.filter(r=>r.path==='/auth/v1/verify').length,0);
    const good=new URL(backend+'/auth/v1/verify');good.searchParams.set('token',tokenHash);good.searchParams.set('type','magiclink');good.searchParams.set('redirect_to',base+'/account');
    await page.getByLabel('Paste your copied sign-in link').fill(good.href);
    await page.getByRole('button',{name:'Finish sign-in here'}).click();
    await page.getByText('Email: Verified',{exact:true}).waitFor();
    await page.getByText('Phone: Not verified',{exact:true}).waitFor();
    assert.equal(received.filter(r=>r.path==='/auth/v1/verify').length,1);
    await page.getByLabel('Mobile number',{exact:true}).fill(viewport.width===390?'(509) 555-0123':'+1 509-555-0123');
    await page.getByRole('button',{name:'Send code',exact:true}).click();
    await page.getByLabel('Verification code',{exact:true}).fill('123456');
    await page.getByRole('button',{name:'Verify phone'}).click();
    await page.getByText('Phone: Verified',{exact:true}).waitFor();
    await page.getByLabel('Display name or farm name',{exact:true}).fill('Cedar Creek Test Farm');
    await page.getByRole('textbox',{name:'City',exact:true}).fill('Entiat');
    await page.getByLabel('State',{exact:true}).selectOption('ID');
    assert.ok(await page.getByText('Currently private',{exact:true}).isVisible());
    await page.getByLabel('Cash',{exact:true}).check();
    await page.getByLabel(/Publish my seller profile/).check();
    await page.getByRole('button',{name:'Save & publish profile'}).click();
    await page.getByRole('link',{name:/Create a listing/}).waitFor();
    assert.equal(profile.display_name,'Cedar Creek Test Farm');
    assert.equal(profile.state,'ID');
    assert.ok(await page.getByText('Currently public',{exact:true}).isVisible());
    assert.ok(await page.getByRole('link',{name:'View public profile'}).isVisible());
    assert.deepEqual(profile.payment_methods,['cash']);
    await page.getByLabel(/Publish my seller profile/).uncheck();
    assert.ok(await page.getByText('Currently public',{exact:true}).isVisible(),'Saved state is unchanged before saving');
    await page.getByRole('button',{name:'Save & make profile private'}).click();
    await page.getByText('Currently private',{exact:true}).waitFor();
    assert.equal(profile.is_public,false);assert.equal(await page.getByRole('link',{name:/Create a listing/}).count(),0);
    await page.getByLabel(/Publish my seller profile/).check();
    await page.getByRole('button',{name:'Save & publish profile'}).click();
    await page.getByRole('link',{name:/Create a listing/}).waitFor();
    assert.equal(profile.is_public,true);assert.equal(profile.display_name,'Cedar Creek Test Farm');
    await page.getByRole('link',{name:/Create a listing/}).click();
    await page.getByRole('button',{name:'Submit for review'}).waitFor();
    const paymentPreview=page.getByRole('region',{name:'Preferred payment methods'});
    await paymentPreview.getByText('Cash',{exact:true}).waitFor();
    assert.equal(await paymentPreview.getByRole('link',{name:/Edit payment preferences/}).getAttribute('href'),'/account#payment-methods');
    await page.getByRole('button',{name:'Wanted / ISO',exact:true}).click();
    assert.equal(await paymentPreview.count(),0);
    await page.getByLabel('Title',{exact:true}).fill('Wanted seed potatoes');
    await page.getByLabel('Description',{exact:true}).fill('Private simulated browser test only.');
    const dateInput=page.locator('input[type="date"]');
    const day=await dateInput.getAttribute('min');
    const addDays=n=>{const d=new Date(day+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
    await dateInput.fill(addDays(3));
    await page.getByRole('textbox',{name:'City',exact:true}).fill('Entiat');
    await page.getByLabel('ZIP code',{exact:true}).fill('83702');
    await page.getByLabel(/I am responsible for my listing/).check();
    await page.getByRole('button',{name:'Submit for review'}).click();
    await page.getByRole('heading',{name:'Submitted for review'}).waitFor();
    assert.equal(listings.length,1);assert.equal(listings[0].kind,'wanted');assert.equal(listings[0].state,'ID');assert.equal(listings[0].time_zone,'America/Denver');assert.equal(listings[0].photo_path,null);assert.equal(listings[0].price_usd,null);
    await page.getByRole('link',{name:'My listings',exact:true}).click();
    await page.getByRole('heading',{name:'Wanted seed potatoes'}).waitFor();
    await page.getByRole('heading',{name:'Listing reminders'}).waitFor();
    await page.getByRole('button',{name:'Change need-by date'}).click();
    await page.locator('input[type="date"]').fill(addDays(7));
    await page.getByRole('button',{name:'Save date'}).click();
    await page.getByText('Need-by date updated.',{exact:true}).waitFor();
    assert.equal(listings[0].need_by,addDays(7));
    await page.getByRole('button',{name:'Mark fulfilled'}).click();
    await page.getByText('Fulfilled',{exact:true}).waitFor();
    assert.equal(listings[0].status,'sold');
    // Ordinary account cannot reach the moderation queue.
    await page.goto(base+'/moderation');
    await page.getByText('This account is not authorized to moderate listings.',{exact:true}).waitFor();
    assert.equal(received.filter(r=>r.path==='/rest/v1/rpc/bulletin_moderation_queue').length,0);
    await page.goto(base+'/post');
    await page.getByRole('button',{name:'Submit for review'}).waitFor();
    if(process.env.NEXT_PUBLIC_BULLETIN_AI_ENABLED==='true'){
      await page.getByText('Help me write my listing',{exact:true}).click();
      await page.getByLabel('Tell us what you are selling or looking for').fill('Five newborn piglets available. Ready in two months. $100 each.');
      await page.getByRole('button',{name:'Generate AI draft',exact:true}).click();
      const draftReview=page.getByRole('region',{name:'Draft review'});
      await draftReview.getByRole('heading',{name:'Review this suggestion'}).waitFor();
      assert.equal(await draftReview.getByText('Not yet specified',{exact:true}).count(),0);
      const detail='Five available pick up city is Entiat, Washington. ZIP Code is 98822.';
      for(let i=0;i<3;i++){
        await draftReview.getByLabel('Add any missing details').fill(detail);
        await draftReview.getByRole('button',{name:'Update draft',exact:true}).click();
        await draftReview.getByText('All essential draft details captured.',{exact:true}).waitFor();
        await draftReview.getByText('Entiat, WA, 98822',{exact:true}).waitFor();
      }
      assert.equal(draftRequests,1,'Simple clarifications must not consume AI quota');
      assert.ok(await draftReview.getByText(/Ready in two months/).isVisible());
      await draftReview.getByText('Edit quantity, price or pickup details directly',{exact:true}).click();
      await draftReview.getByLabel('Draft quantity').fill('6');
      await draftReview.getByRole('button',{name:'Save these details'}).click();
      await draftReview.getByText('Quantity available: 6.',{exact:false}).waitFor();
      assert.equal(draftRequests,1);
      const guide=draftReview.getByRole('region',{name:'Guided listing questions'});
      await guide.getByLabel(/What breed or cross/).fill('Idaho Pasture Pig');
      await guide.getByRole('button',{name:'Save answer',exact:true}).click();
      await guide.getByLabel(/What sex or class/).selectOption('mixed');
      await guide.getByRole('button',{name:'Save answer',exact:true}).click();
      await guide.getByLabel(/intended agricultural purpose/).selectOption('fair_project');
      await guide.getByRole('button',{name:'Save answer',exact:true}).click();
      await guide.getByLabel('Pasture-raised',{exact:true}).check();
      await guide.getByRole('button',{name:'Save answer',exact:true}).click();
      assert.equal(draftRequests,1,'Category-specific answers must not consume AI quota');
      await draftReview.getByRole('button',{name:'Use draft and review'}).click();
      assert.equal(await page.getByLabel('Quantity available',{exact:true}).inputValue(),'6');
      assert.equal(await page.getByLabel('Breed',{exact:true}).inputValue(),'Idaho Pasture Pig');
      assert.equal(await page.getByRole('combobox',{name:/^Sex/}).inputValue(),'mixed');
      assert.equal(await page.getByRole('combobox',{name:/Purpose/}).inputValue(),'fair_project');
      await page.getByText('Production details (optional)',{exact:false}).click();
      assert.ok(await page.getByLabel('Pasture-raised',{exact:true}).isChecked());
      assert.equal(await page.getByLabel('Price ($)',{exact:true}).inputValue(),'100');
      assert.equal(await page.getByLabel('ZIP code',{exact:true}).inputValue(),'98822');
      assert.equal(listings.length,1,'Draft changes never publish a listing');
      await page.reload();await page.getByRole('button',{name:'Submit for review'}).waitFor();
      await page.getByText('Help me write my listing',{exact:true}).click();
      await page.getByLabel('Tell us what you are selling or looking for').fill('Two 4-month-old lambs for sale, $150 each. Pickup in Entiat, WA 98822.');
      await page.getByRole('button',{name:'Generate AI draft',exact:true}).click();
      await page.getByRole('heading',{name:'Review this suggestion'}).waitFor();
      assert.equal(listings.length,1,'AI must never publish automatically');
      await page.getByRole('button',{name:'Use draft and review'}).click();
      assert.equal(await page.getByRole('combobox',{name:/Farm animal/}).inputValue(),'sheep');
      assert.equal(await page.getByLabel('Quantity available',{exact:true}).inputValue(),'2');
      assert.equal(await page.getByLabel('Price ($)',{exact:true}).inputValue(),'150');
      await page.reload();await page.getByRole('button',{name:'Submit for review'}).waitFor();
      // The questionnaire must also carry category-specific date and butcher-fee fields into the real form.
      await page.getByText('Help me write my listing',{exact:true}).click();
      await page.getByLabel('Tell us what you are selling or looking for').fill('Two half pig shares available, $5 per lb hanging weight. Pickup in Entiat, WA 98822.');
      await page.getByRole('button',{name:'Create draft on device'}).click();
      const shareGuide=page.getByRole('region',{name:'Guided listing questions'});
      const processing=shareGuide.getByLabel(/What is the expected processing date/);
      await processing.waitFor();
      const processingDate=await processing.getAttribute('min');
      await processing.fill(processingDate);
      await shareGuide.getByRole('button',{name:'Save answer',exact:true}).click();
      await shareGuide.getByRole('button',{name:'Skip',exact:true}).click(); // production details
      await shareGuide.getByLabel(/estimated butcher fee per pound/).fill('0.95');
      await shareGuide.getByRole('button',{name:'Save answer',exact:true}).click();
      await shareGuide.getByLabel(/separate flat butcher fee/).fill('100');
      await shareGuide.getByRole('button',{name:'Save answer',exact:true}).click();
      await shareGuide.getByLabel(/Does the flat butcher fee apply/).selectOption('animal');
      await shareGuide.getByRole('button',{name:'Save answer',exact:true}).click();
      await page.getByRole('button',{name:'Use draft and review'}).click();
      assert.equal(await page.getByLabel('Expected processing date',{exact:false}).inputValue(),processingDate);
      assert.equal(await page.getByLabel('Per lb hanging ($)',{exact:true}).inputValue(),'0.95');
      assert.equal(await page.getByLabel('Flat fee ($)',{exact:true}).inputValue(),'100');
      assert.equal(await page.getByRole('combobox',{name:/Flat fee applies to/}).inputValue(),'animal');
      assert.equal(await page.getByLabel(/This is an ownership share arranged before slaughter/).isChecked(),false);
      assert.equal(await page.getByLabel(/I am responsible for my listing/).isChecked(),false);
      await page.reload();await page.getByRole('button',{name:'Submit for review'}).waitFor();
    }
    await page.getByRole('combobox',{name:/Category/}).selectOption('livestock');
    await page.getByRole('combobox',{name:/Farm animal/}).selectOption('pig');
    await page.getByLabel('Title',{exact:true}).fill('Mock feeder piglets');
    await page.getByLabel('Description',{exact:true}).fill('This private, simulated sale is never published.');
    await page.getByLabel('Breed',{exact:true}).fill('Idaho Pasture Pig');
    await page.getByText('Production details (optional)',{exact:true}).click();
    await page.getByLabel('Pasture-raised',{exact:true}).check();
    await page.getByLabel('Age',{exact:true}).fill('8 weeks');
    await page.getByRole('combobox',{name:/^Sex/}).selectOption('barrow');
    await page.getByRole('combobox',{name:/Purpose/}).selectOption('fair_project');
    await page.getByLabel('Price ($)',{exact:true}).fill('150');
    await page.getByRole('textbox',{name:'City',exact:true}).fill('Entiat');
    await page.getByLabel('ZIP code',{exact:true}).fill('83702');
    await page.locator('input[type="file"]').setInputFiles({name:'synthetic-test.png',mimeType:'image/png',buffer:tinyPng});
    await page.getByRole('img',{name:'Preview of your selected listing photo'}).waitFor();
    assert.equal(photos.size,0,'Selection is local until submission');
    await page.getByLabel(/I am responsible for my listing/).check();
    await page.getByRole('button',{name:'Submit for review'}).click();
    try{await page.getByRole('heading',{name:'Submitted for review'}).waitFor();}catch(e){console.log('SALE DEBUG',await page.locator('main').innerText(),received.map(r=>r.method+' '+r.path),unexpected);throw e;}
    assert.equal(photos.size,1);assert.equal(listings.length,2);
    const sale=listings[1],originalExpiry=sale.expires_at,originalPhoto=sale.photo_path,originalRevision=sale.content_revision;
    assert.equal(sale.status,'pending');assert.ok(photos.has(originalPhoto));assert.equal(sale.livestock_breed,'Idaho Pasture Pig');assert.deepEqual(sale.production_traits,['pasture_raised']);assert.equal(sale.livestock_sex,'barrow');assert.equal(sale.livestock_purpose,'fair_project');assert.equal(sale.price_unit,'head');
    // Simulate an authorized reviewer UI; the actual DB permissions have separate tests.
    moderator=true;
    await page.goto(base+'/moderation');
    await page.getByRole('heading',{name:'Mock feeder piglets'}).waitFor();
    await page.getByRole('img',{name:'Seller-submitted listing photo for review'}).waitFor();
    assert.ok(await page.getByRole('button',{name:'Approve listing'}).isDisabled());
    await page.getByLabel(/I reviewed the listing, photo/).check();
    await page.getByRole('button',{name:'Approve listing'}).click();
    await page.getByText('No listings awaiting review.',{exact:true}).waitFor();
    assert.equal(sale.status,'active');assert.notEqual(sale.content_revision,originalRevision);
    const reviewedRevision=sale.content_revision;
    await page.getByRole('button',{name:'History',exact:true}).click();
    await page.getByRole('heading',{name:'Mock feeder piglets'}).waitFor();
    moderator=false;
    await page.goto(base+'/edit/'+sale.id);
    await page.getByRole('button',{name:'Submit changes for review'}).waitFor();
    assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'Mock feeder piglets');
    assert.ok(await page.getByRole('combobox',{name:/Category/}).isDisabled());
    await page.getByLabel('Title',{exact:true}).fill('Mock piglets updated');
    await page.getByLabel('Price ($)',{exact:true}).fill('155');
    await page.getByLabel(/I am responsible for my listing/).check();
    await page.getByRole('button',{name:'Submit changes for review'}).click();
    await page.getByRole('heading',{name:'Changes submitted for review'}).waitFor();
    assert.equal(sale.title,'Mock piglets updated');assert.equal(sale.price_usd,155);assert.equal(sale.status,'pending');assert.equal(sale.expires_at,originalExpiry);assert.equal(sale.photo_path,originalPhoto);assert.notEqual(sale.content_revision,reviewedRevision);assert.equal(photos.size,1);
    await page.goto(base+'/edit/'+sale.id);
    await page.getByRole('button',{name:'Submit changes for review'}).waitFor();
    await page.locator('input[type="file"]').setInputFiles({name:'replacement-test.png',mimeType:'image/png',buffer:tinyPng});
    await page.getByRole('img',{name:'Preview of your selected listing photo'}).waitFor();
    await page.getByLabel(/I am responsible for my listing/).check();
    await page.getByRole('button',{name:'Submit changes for review'}).click();
    await page.getByRole('heading',{name:'Changes submitted for review'}).waitFor();
    assert.notEqual(sale.photo_path,originalPhoto);assert.equal(sale.status,'pending');assert.equal(sale.expires_at,originalExpiry);assert.equal(photos.size,2);
    // Exercise real browser form submission against the isolated API mock for each priority food category.
    for(const food of [{category:'eggs',type:'duck_eggs',label:'Type of eggs',notes:'Egg size / flock notes',detail:'Mixed shell colors',unit:'dozen',title:'Mock farm duck eggs',price:'6'},{category:'baked',type:'bread',label:'Type of baked goods',notes:'Ingredients / allergen notes',detail:'Contains wheat',unit:'loaf',title:'Mock sourdough loaves',price:'12'}]){
      await page.goto(base+'/post?category='+food.category);
      await page.getByRole('button',{name:'Submit for review'}).waitFor();
      await page.getByRole('combobox',{name:new RegExp(food.label)}).selectOption(food.type);
      await page.getByLabel(new RegExp(food.notes)).fill(food.detail);
      await page.getByLabel('Title',{exact:true}).fill(food.title);
      await page.getByLabel('Description',{exact:true}).fill('Private simulated product listing for local QA.');
      await page.getByRole('combobox',{name:'Per',exact:true}).selectOption(food.unit);
      await page.getByLabel('Price ($)',{exact:true}).fill(food.price);
      await page.getByLabel('Quantity available',{exact:true}).fill('4');
      await page.getByRole('textbox',{name:'City',exact:true}).fill('Entiat');
      await page.getByLabel('ZIP code',{exact:true}).fill('83702');
      await page.locator('input[type="file"]').setInputFiles({name:'synthetic-test.png',mimeType:'image/png',buffer:tinyPng});
      if(food.category==='eggs')await page.getByLabel(/These are eggs from my own flock/).check();
      await page.getByLabel(/I am responsible for my listing/).check();
      await page.getByRole('button',{name:'Submit for review'}).click();
      await page.getByRole('heading',{name:'Submitted for review'}).waitFor();
      const posted=listings.at(-1);assert.equal(posted.category,food.category);assert.equal(posted.food_kind,food.type);assert.equal(posted.food_notes,food.detail);assert.equal(posted.price_unit,food.unit);assert.equal(posted.quantity,4);assert.ok(photos.has(posted.photo_path));
    }
    // Private saved and messaging records exist only in the intercepted browser API.
    await page.goto(base+'/saved');
    await page.getByRole('link',{name:savedListing.title}).waitFor();
    await page.getByRole('button',{name:'Remove',exact:true}).click();
    await page.getByText('No saved listings yet.',{exact:true}).waitFor();
    assert.equal(savedRows.length,0);
    await page.goto(base+'/messages');
    await page.getByText('1 unread',{exact:true}).waitFor();
    await page.getByRole('button',{name:/Local-only seedling conversation/}).click();
    await page.getByText('Mock neighbor asks about pickup.',{exact:true}).waitFor();
    await page.getByText('1 unread',{exact:true}).waitFor({state:'hidden'});
    assert.equal(thread.unread,0);
    if(process.env.NEXT_PUBLIC_BULLETIN_AI_ENABLED==='true'){
      await page.getByText('Help me reply with AI',{exact:true}).click();
      await page.getByLabel('What would you like to tell the buyer?').fill('I can discuss Saturday morning pickup.');
      await page.getByRole('button',{name:'Draft reply',exact:true}).click();
      await page.getByText('Thanks for reaching out! Saturday morning may work for pickup.',{exact:true}).waitFor();
      assert.equal(messages.length,1,'AI draft cannot send a message');
      await page.getByRole('button',{name:'Use this reply'}).click();
      assert.equal(await page.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Thanks for reaching out! Saturday morning may work for pickup.');
      assert.equal(messages.length,1,'Applying the draft does not send it');
      await page.getByRole('textbox',{name:'Message',exact:true}).fill('');
    }
    await page.getByRole('button',{name:'When is pickup?',exact:true}).click();
    assert.equal(await page.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'When is pickup?');
    assert.equal(messages.length,1,'Quick reply only drafts; it must not send automatically');
    await page.getByRole('button',{name:'Send message',exact:true}).click();
    await page.getByText('When is pickup?',{exact:true}).filter({visible:true}).first().waitFor();
    assert.equal(messages.length,2);
    await page.getByRole('button',{name:'Mute',exact:true}).click();
    await page.getByRole('button',{name:'Unmute',exact:true}).waitFor();
    assert.ok(thread.muted);
    await page.getByRole('button',{name:'Unmute',exact:true}).click();
    await page.getByRole('button',{name:'Mute',exact:true}).waitFor();
    assert.equal(thread.muted,false);
    await page.getByText('Conversation safety',{exact:true}).click();
    await page.getByRole('button',{name:'Block this person',exact:true}).click();
    await page.getByText("You've blocked this person.",{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Send message',exact:true}).count(),0);
    await page.getByRole('button',{name:'Unblock this person',exact:true}).click();
    await page.getByRole('button',{name:'Send message',exact:true}).waitFor();
    assert.equal(thread.blocked_by_me,false);
    const width=await page.evaluate(()=>({screen:document.documentElement.clientWidth,body:document.documentElement.scrollWidth}));
    assert.ok(width.body<=width.screen+2,JSON.stringify(width));
    await page.goto(base+'/account');
    await page.getByRole('button',{name:'Sign out'}).click();
    await page.getByRole('heading',{name:'Sign in or create an account'}).waitFor();
    // Returning sellers can sign in in the current browser without crossing an email-link redirect.
    await page.getByRole('button',{name:'Text me a code'}).click();
    await page.getByLabel('Verified mobile number').fill('5095559999');
    await page.getByRole('button',{name:'Send text code'}).click();
    await page.getByText(/We couldn't send a code/).waitFor();
    assert.equal(await page.getByRole('heading',{name:'Account verification'}).count(),0);
    await page.getByLabel('Verified mobile number').fill('(509) 555-0123');
    await page.getByRole('button',{name:'Send text code'}).click();
    await page.getByRole('heading',{name:'Enter your text code'}).waitFor();
    assert.ok(await page.getByRole('button',{name:/Resend in/}).isDisabled());
    await page.getByLabel('Text sign-in code').fill('111111');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByText(/That code could not be verified/).waitFor();
    await page.getByLabel('Text sign-in code').fill('654321');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByText('Email: Verified',{exact:true}).waitFor();
    await page.getByText('Phone: Verified',{exact:true}).waitFor();
    await page.getByRole('link',{name:'View public profile'}).waitFor();
    assert.equal(await page.getByLabel('Display name or farm name').inputValue(),'Cedar Creek Test Farm');
    await page.reload();
    await page.getByText('Phone: Verified',{exact:true}).waitFor();
    await page.getByRole('link',{name:'View public profile'}).waitFor();
    assert.equal(await page.getByLabel('Display name or farm name').inputValue(),'Cedar Creek Test Farm');
    assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
    await context.close();
    console.log(`${viewport.width}px: simulated email link recovery, verified-phone sign-in, reload persistence, phone verification, profile, wanted submission, expiry reminder, renewal, fulfillment, livestock, egg and bakery photo submissions, moderation, revision-safe edits, replacement photo, saved listings, unread/mute, private quick replies and sign-out passed.`);
  }
}finally{await browser?.close();app.kill();}
