const fs = require('node:fs');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, getDocFromServer, runTransaction, serverTimestamp, Timestamp } = require('firebase/firestore');
const projectId = 'demo-rwandain-draft-submit';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8189' && process.env.FIRESTORE_EMULATOR_HOST !== 'localhost:8189') throw Error('Refusing to run outside isolated emulator');
const initialTime = Timestamp.fromMillis(1700000000000);
const roles = { owner:'admin', reporter:'reporter', other:'reporter', reader:'reader', disabled:'reporter', editor:'admin' };
const email = uid => uid==='owner'?'wowhapjs@gmail.com':`${uid}@example.test`;
const base = (id, author='owner', more={}) => ({id,author_id:author,category_id:'common',slug:'rwanda-in-story-a03c4f',headline:'Example article draft',subtitle:null,body:'<p>Example article body with a photo and a caption.</p>',author_name_snapshot:'Example Author',status:'draft',priority:'normal',is_deleted:false,content_version:1,row_version:1,last_reviewed_version:0,revision_note:null,headline_promoted_at:null,featured_image_url:'data:image/webp;base64,'+'A'.repeat(294000),featured_image_caption:'Photo caption',featured_image_credit:null,featured_image_alt:'Example photo',keywords:[],created_at:initialTime,updated_at:initialTime,submitted_at:null,published_at:null,...more});
const feed = {schema_version:1,valid:true,normalized:true,generation:'feed_before',updated_at:initialTime,payload:'{}'};
function client(env,uid,verified=true){return uid?env.authenticatedContext(uid,{email:email(uid),email_verified:verified}).firestore():env.unauthenticatedContext().firestore();}
async function seed(env,id,author='owner',more={}){await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const [uid,role] of Object.entries(roles))await setDoc(doc(db,'users',uid),{role,is_active:uid!=='disabled'});await setDoc(doc(db,'public_feed','home'),feed);await setDoc(doc(db,'articles',id),base(id,author,more));});}
async function submit(db,id,overrides={}){const ref=doc(db,'articles',id);return runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,{category_id:'common',slug:'rwanda-in-story-a03c4f',headline:'Example article draft',subtitle:null,body:'<p>Edited article body and inline caption after reopening the draft.</p>',featured_image_url:base(id).featured_image_url,featured_image_caption:'Updated caption',featured_image_credit:null,featured_image_alt:'Example photo',keywords:[],status:'pending_review',priority:'normal',content_version:2,row_version:2,submitted_at:serverTimestamp(),updated_at:serverTimestamp(),...overrides});});}
let count=0; async function check(name, fn){await fn();count++;console.log('PASS',name);}
function savePayload(id,overrides={}) {return {category_id:'common',slug:'rwanda-in-story-a03c4f',headline:'Reopened edited title',subtitle:'Edited subtitle',body:'<p>Reopened edited body.</p><figure class="rw-block rw-photo-center"><img src="rwmedia://photo_1"><figcaption>Edited caption</figcaption></figure>',featured_image_url:base(id).featured_image_url,featured_image_caption:'Changed caption',featured_image_credit:'Source',featured_image_alt:'Photo',keywords:['news'],content_version:2,row_version:2,updated_at:serverTimestamp(),...overrides};}
async function save(db,id,overrides={}) {const ref=doc(db,'articles',id);return runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,savePayload(id,overrides));});}
async function baseline(){const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('tests/baseline.rules','utf8')}});try{await env.clearFirestore();await seed(env,'baseline');try{await save(client(env,'owner'),'baseline');console.log('BASELINE: synthetic reopened draft saved successfully; production denial not reproduced by this fixture.');}catch(e){if(e.code!=='permission-denied')throw e;console.log('BASELINE: permission-denied reproduced with synthetic reopened draft.');}}finally{await env.cleanup();}}
async function main(){await baseline();const env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});try{await env.clearFirestore();let n=0;async function scenario(name,uid,author,more,overrides,allow,verified=true){const id=`case_${++n}`;await seed(env,id,author,more);const db=client(env,uid,verified);await check(name,()=>allow?assertSucceeds(submit(db,id,overrides)):assertFails(submit(db,id,overrides)));if(allow){const snap=await getDocFromServer(doc(db,'articles',id));if(snap.data().status!=='pending_review'||snap.data().row_version!==2)throw Error('Unexpected persisted result');}}
await scenario('bootstrap admin saved draft -> submit','owner','owner',{}, {},true);
await scenario('active reporter own draft -> submit','reporter','reporter',{}, {},true);
await scenario('active admin other author draft -> submit','editor','reporter',{}, {},true);
await scenario('active admin own draft -> submit','editor','editor',{}, {},true);
await scenario('active admin other author revision -> submit','editor','reporter',{status:'revision_required'}, {},true);
await scenario('revision required -> resubmit','reporter','reporter',{status:'revision_required'}, {},true);
await scenario('unpublished -> resubmit','owner','owner',{status:'unpublished'}, {},true);
await scenario('other reporter denied','other','reporter',{}, {},false);
await scenario('reader denied','reader','reader',{}, {},false);
await scenario('inactive reporter denied','disabled','disabled',{}, {},false);
await scenario('unverified email denied','owner','owner',{}, {},false,false);
await scenario('trashed draft denied','owner','owner',{is_deleted:true}, {},false);
await scenario('author mutation denied','owner','owner',{}, {author_id:'other'},false);
await scenario('unexpected field denied','owner','owner',{}, {unexpected:true},false);
await scenario('wrong row version denied','owner','owner',{}, {row_version:4},false);
await scenario('wrong content version denied','owner','owner',{}, {content_version:4},false);
await scenario('wrong priority denied','owner','owner',{}, {priority:'headline'},false);
await scenario('oversized cover denied','owner','owner',{}, {featured_image_url:'A'.repeat(400001)},false);
await scenario('wrong submission timestamp denied','owner','owner',{}, {submitted_at:initialTime},false);
await scenario('old published timestamp denied','owner','owner',{published_at:initialTime}, {},false);
// Full-payload Save Changes regression and direct unauthorized writes (no read prerequisite).
async function saveCase(name,uid,author,more,overrides,allow,verified=true){const id=`save_${++n}`;await seed(env,id,author,more);const db=client(env,uid,verified);await check(name,()=>allow?assertSucceeds(save(db,id,overrides)):assertFails(updateDoc(doc(db,'articles',id),savePayload(id,overrides))));if(allow){const snap=await getDocFromServer(doc(db,'articles',id));if(snap.data().status!==(more.status||'draft')||snap.data().row_version!==2||snap.data().content_version!==2)throw Error('Unexpected saved result');}}
await saveCase('bootstrap admin reopened draft full payload save','owner','owner',{}, {},true);
await saveCase('reporter own draft save','reporter','reporter',{}, {},true);
await saveCase('admin other author draft save','editor','reporter',{}, {},true);
await saveCase('active admin own draft save','editor','editor',{}, {},true);
await saveCase('reporter revision-required save','reporter','reporter',{status:'revision_required'}, {},true);
await saveCase('reporter unpublished save','reporter','reporter',{status:'unpublished'}, {},true);
await saveCase('admin pending-review save','editor','reporter',{status:'pending_review'}, {},true);
await saveCase('other reporter cannot save','other','reporter',{}, {},false);
await saveCase('reader cannot save','reader','reader',{}, {},false);
await saveCase('inactive reporter cannot save','disabled','disabled',{}, {},false);
await saveCase('unverified admin cannot save','owner','owner',{}, {},false,false);
await saveCase('reporter pending-review save denied','reporter','reporter',{status:'pending_review'}, {},false);
await saveCase('trashed article save denied','owner','owner',{is_deleted:true}, {},false);
await saveCase('author mutation denied on save','owner','owner',{}, {author_id:'other'},false);
await saveCase('priority mutation denied on save','owner','owner',{}, {priority:'headline'},false);
await saveCase('unknown field denied on save','owner','owner',{}, {unexpected:true},false);
await saveCase('wrong row version denied on save','owner','owner',{}, {row_version:5},false);
await saveCase('wrong content version denied on save','owner','owner',{}, {content_version:5},false);
await saveCase('cover over limit denied on save','owner','owner',{}, {featured_image_url:'A'.repeat(400001)},false);
await saveCase('timestamp spoof denied on save','owner','owner',{}, {updated_at:initialTime},false);
// Check create -> reload -> save -> submit without bypass for article creation.
const db=client(env,'owner');const id='full_flow';await seed(env,'seed_only');const ref=doc(db,'articles',id);await check('create draft',()=>assertSucceeds(setDoc(ref,{...base(id),created_at:serverTimestamp(),updated_at:serverTimestamp()})));await check('reload draft',()=>assertSucceeds(getDocFromServer(ref)));await check('save reopened draft',()=>assertSucceeds(save(db,id)));await check('submit reopened draft after save',()=>assertSucceeds(submit(db,id,{content_version:3,row_version:3})));const feedRef=doc(db,'public_feed','home');const publishFields={status:'published',priority:'normal',is_deleted:false,last_reviewed_version:3,revision_note:null,published_at:serverTimestamp(),row_version:4,updated_at:serverTimestamp()};await check('publish without invalidating feed denied',()=>assertFails(runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,publishFields);})));await check('publish with atomic feed invalidation',()=>assertSucceeds(runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,publishFields);tx.set(feedRef,{valid:false,payload:'',generation:'feed_publish',updated_at:serverTimestamp()},{merge:true});})));await check('public feed rebuild',()=>assertSucceeds(runTransaction(db,async tx=>{await tx.get(feedRef);tx.set(feedRef,{schema_version:1,valid:true,normalized:true,generation:'feed_publish',updated_at:serverTimestamp(),payload:'{}'});})));await check('public can read feed',()=>assertSucceeds(getDocFromServer(doc(client(env,null),'public_feed','home'))));await check('published edit without feed invalidation denied',()=>assertFails(runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,{headline:'Live edited title',content_version:4,row_version:5,updated_at:serverTimestamp()});})));await check('published edit with feed invalidation',()=>assertSucceeds(runTransaction(db,async tx=>{await tx.get(ref);tx.update(ref,{headline:'Live edited title',content_version:4,row_version:5,updated_at:serverTimestamp()});tx.set(feedRef,{valid:false,payload:'',generation:'feed_edit',updated_at:serverTimestamp()},{merge:true});})));// Non-bootstrap admin workflow and published full payload edits.
const ed=client(env,'editor');const live='live_regular_admin';await seed(env,live,'reporter',{status:'published',published_at:initialTime,submitted_at:initialTime});const liveRef=doc(ed,'articles',live);const edFeed=doc(ed,'public_feed','home');
async function edWrite(fields,generation){return runTransaction(ed,async tx=>{await tx.get(liveRef);tx.update(liveRef,fields);tx.set(edFeed,{valid:false,payload:'',generation,updated_at:serverTimestamp()},{merge:true});});}
await check('regular admin live full payload without feed invalidation denied',()=>assertFails(save(ed,live)));
await check('regular admin live oversized body denied',()=>assertFails(edWrite(savePayload(live,{body:'x'.repeat(400001)}),'feed_bad_body')));
await check('regular admin live invalid caption denied',()=>assertFails(edWrite(savePayload(live,{featured_image_caption:'x'.repeat(721)}),'feed_bad_caption')));
await check('regular admin live immutable review metadata denied',()=>assertFails(edWrite(savePayload(live,{last_reviewed_version:99}),'feed_bad_review')));
await check('regular admin live full payload save',()=>assertSucceeds(edWrite(savePayload(live),'feed_live_regular')));
await check('regular admin published priority update',()=>assertSucceeds(edWrite({priority:'important',headline_promoted_at:null,row_version:3,updated_at:serverTimestamp()},'feed_priority_regular')));
await check('regular admin unpublish',()=>assertSucceeds(edWrite({status:'unpublished',priority:'normal',headline_promoted_at:null,published_at:null,row_version:4,updated_at:serverTimestamp()},'feed_unpublish_regular')));
await check('regular admin trash unpublished',()=>assertSucceeds(updateDoc(liveRef,{is_deleted:true,status:'draft',priority:'normal',headline_promoted_at:null,published_at:null,deleted_at:serverTimestamp(),deleted_by:'editor',trash_expires_at:Timestamp.fromMillis(1900000000000),row_version:5,updated_at:serverTimestamp()})));
await check('regular admin restore',()=>assertSucceeds(updateDoc(liveRef,{is_deleted:false,status:'draft',priority:'normal',deleted_at:null,deleted_by:null,trash_expires_at:null,row_version:6,updated_at:serverTimestamp()})));
console.log(`PATCHED: ${count} cases passed`);}finally{await env.cleanup();}}
main().catch(e=>{console.error(e);process.exitCode=1;});
