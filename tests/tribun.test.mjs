import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMatchPosts,validatePost,randomQuoteByDate,FAN_ACCOUNTS} from '../tribun-engine.mjs';
import {onRequest,RETENTION_DAYS} from '../functions/api/tribun.js';

const makeRequest=(method,body=null,key='super-secret-key')=>new Request('https://example.pages.dev/api/tribun',{
  method,
  ...(method==='POST'?{headers:{'Content-Type':'application/json','X-Team-Key':key,'Origin':'https://example.pages.dev'},body:JSON.stringify(body)}:{})
});
const goodBody={author:'KargaFanı',body:'Maç sonrası VAR odasını kapatıyoruz!'};
const now=()=>new Date().toISOString();
const daysAgo=n=>new Date(Date.now()-n*86400000).toISOString();
function mockDb(seed=[]){
  const rows=[...seed];
  const prepare = query=>({
    bind(...args){
      return {
        async first(){
          if(query.startsWith('SELECT COUNT('))return {n:rows.filter(r=>r.author===args[0]&&r.created_at>=args[1]).length};
          if(query.startsWith('SELECT id'))return rows.find(r=>r.id===args[0]&&r.parent_id===null&&r.created_at>=args[1])||null;
          throw Error('unexpected SELECT first: '+query);
        },
        async all(){
          assert.match(query,/SELECT id,author,body/);
          return {results:rows.filter(r=>r.created_at>=args[0]).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,150)};
        },
        async run(){
          if(query.startsWith('DELETE FROM')) {
            const cutoff=args[0];
            for(let i=rows.length-1;i>=0;i--){
              const r=rows[i];
              const validParent=!r.parent_id?.startsWith('p_') || rows.some(p=>p.id===r.parent_id&&p.parent_id===null&&p.created_at>=cutoff);
              if(r.created_at<cutoff || !validParent)rows.splice(i,1);
            }
            return {success:true};
          }
          if(query.startsWith('INSERT INTO')){
            const [id,author,body,parent_id,created_at]=args;
            rows.push({id,author,body,parent_id,created_at});return {success:true};
          }
          throw Error('unexpected run: '+query);
        }
      };
    }
  });
  return {rows,prepare};
}
const envFor=db=>({TRIBUN_DB:db,TRIBUN_WRITE_KEY:'super-secret-key'});
const mockRow=(id,age,parent_id=null)=>({id,author:'testuser',body:'test body',parent_id,created_at:daysAgo(age)});

test('EA kaynakli gönderiler fan hesaplarından gelir ve deterministiktir',()=>{
  const m=[{id:'12345',goals:5,conceded:0,opponent:'tembel fc',timestamp:1796164938}];
  const x=makeMatchPosts(m);
  assert.equal(x[0].id,'match-12345');
  assert.match(x[0].body,/5-0/);
  assert.ok(FAN_ACCOUNTS.includes(x[0].author));
  assert.doesNotMatch(x[0].body, /\(Mizah\)|\(Kurgusal yorum\)/);
  assert.deepEqual(makeMatchPosts(m),x);
});
test('Paylaşım ve yorum sınırları korunur',()=>{
  assert.equal(validatePost(goodBody).ok,true);
  assert.equal(validatePost({...goodBody,author:'<script>'}).ok,false);
  assert.equal(validatePost({...goodBody,body:'x'.repeat(250)}).ok,false);
  assert.equal(validatePost({...goodBody,parentId:'kulis-bahane'}).ok,true);
  assert.equal(validatePost({...goodBody,parentId:'javascript:alert(1)'}).ok,false);
});
test('Günün esprisi aynı gün sabittir',()=>{
  assert.equal(randomQuoteByDate(new Date('2026-12-03T08:00:00Z')), randomQuoteByDate(new Date('2026-12-03T17:00:00Z')));
});
test('D1 yokken güvenli GET ve kapalı POST',async()=>{
  const read=await onRequest({request:makeRequest('GET'),env:{}});
  assert.equal((await read.json()).configured,false);
  const write=await onRequest({request:makeRequest('POST',goodBody),env:{}});
  assert.equal(write.status,503);
});
test('Takım şifresi yoksa veya yanlışsa paylaşım yapılamaz',async()=>{
  const env=envFor(mockDb());
  const resp=await onRequest({request:makeRequest('POST',goodBody,'bad-key'),env});
  assert.equal(resp.status,403);assert.equal(env.TRIBUN_DB.rows.length,0);
});
test('Şifreyle gönderilen paylaşım okunur; saklama süresi 15 gündür',async()=>{
  const env=envFor(mockDb());
  const created=await onRequest({request:makeRequest('POST',goodBody),env});
  assert.equal(created.status,201);
  const createdData=await created.json();
  assert.ok(createdData.post.id.startsWith('p_'));
  const read=await onRequest({request:makeRequest('GET'),env});
  const data=await read.json();
  assert.equal(data.posts.length,1);
  assert.equal(data.retentionDays,15);
  assert.equal(RETENTION_DAYS,15);
});
test('Mevcut paylaşıma yorum yapılabilir',async()=>{
  const env=envFor(mockDb());
  const post=await(await onRequest({request:makeRequest('POST',goodBody),env})).json();
  const reply=await onRequest({request:makeRequest('POST',{...goodBody,body:'Doğru diyorsun!',parentId:post.post.id}),env});
  assert.equal(reply.status,201);
  assert.equal(env.TRIBUN_DB.rows[1].parent_id,post.post.id);
});
test('15 günden eski paylaşımlar ve yorumlar ilk okumada veritabanından silinir',async()=>{
  const db=mockDb([mockRow('p_old',16),mockRow('p_new',2),mockRow('p_reply_old',16,'p_new'),mockRow('p_reply_new',1,'p_new')]);
  const result=await (await onRequest({request:makeRequest('GET'),env:envFor(db)})).json();
  assert.deepEqual(db.rows.map(r=>r.id).sort(),['p_new','p_reply_new']);
  assert.equal(result.posts.length,2);
});
test('Eski gönderiye ait yeni yorum da yetim bırakılmadan temizlenir',async()=>{
  const db=mockDb([mockRow('p_expired',16),mockRow('p_child',1,'p_expired'),mockRow('p_live',1)]);
  const result=await (await onRequest({request:makeRequest('GET'),env:envFor(db)})).json();
  assert.deepEqual(result.posts.map(x=>x.id),['p_live']);
  assert.deepEqual(db.rows.map(r=>r.id),['p_live']);
});
test('Süresi dolmuş paylaşıma yeni yorum kabul edilmez',async()=>{
  const db=mockDb([mockRow('p_00000000-1111-2222-3333-444444444444',16)]);
  const env=envFor(db);
  const out=await onRequest({request:makeRequest('POST',{...goodBody,parentId:'p_00000000-1111-2222-3333-444444444444'}),env});
  assert.equal(out.status,404);
});
test('Sahte yorum parent reddedilir',async()=>{
  const env=envFor(mockDb());
  const out=await onRequest({request:makeRequest('POST',{...goodBody,parentId:'p_00000000-1111-2222-3333-444444444444'}),env});
  assert.equal(out.status,404);
});
