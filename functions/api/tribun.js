/** Cloudflare Pages Function /api/tribun.
 * D1 binding TRIBUN_DB and shared secret TRIBUN_WRITE_KEY are required for writes.
 * Community posts and replies expire after 15 days.
 * Expired rows are hidden and physically pruned on subsequent reads or writes;
 * no separate scheduled Worker, cron, or new deployment is required.
 */
import {validatePost} from '../../tribun-engine.mjs';

export const RETENTION_DAYS = 15;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const headers = {
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
};
const reply = (payload, status=200) => Response.json(payload,{status,headers});
const fail=(message,status=400)=>reply({ok:false,message},status);
function sameOrigin(request) {
  const origin=request.headers.get('Origin');
  return !origin || origin === new URL(request.url).origin;
}
function equalsSafe(a,b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !b) return false;
  const aa=new TextEncoder().encode(a), bb=new TextEncoder().encode(b);
  let diff=aa.length ^ bb.length;
  for (let i=0; i<Math.max(aa.length,bb.length); i++) diff |= (aa[i]||0) ^ (bb[i]||0);
  return diff===0;
}
const sortKey=(row)=>({id:row.id,author:row.author,body:row.body,parentId:row.parent_id,createdAt:row.created_at,type:row.parent_id?'reply':'community'});
const cutoffAt = now => new Date(now - RETENTION_MS).toISOString();

/** Clear expired posts/replies and replies whose parent has expired.
 * A Pages Function cannot run Cron Triggers itself; opportunistic cleanup
 * is adequate for a small friends-only site and needs no extra Worker.
 */
async function prune(db,cutoff) {
  await db.prepare(`DELETE FROM tribune_posts
    WHERE created_at < ?
       OR (parent_id LIKE 'p_%' AND NOT EXISTS (
         SELECT 1 FROM tribune_posts parent
         WHERE parent.id = tribune_posts.parent_id
           AND parent.parent_id IS NULL AND parent.created_at >= ?
       ))`).bind(cutoff,cutoff).run();
}

export async function onRequest({request,env}) {
  if (request.method==='GET') {
    if (!env?.TRIBUN_DB) return reply({ok:true,configured:false,posts:[],retentionDays:RETENTION_DAYS,message:'Tribün veritabanı henüz bağlanmadı.'});
    try {
      const cutoff=cutoffAt(Date.now());
      await prune(env.TRIBUN_DB,cutoff);
      const result=await env.TRIBUN_DB.prepare('SELECT id,author,body,parent_id,created_at FROM tribune_posts WHERE created_at >= ? ORDER BY created_at DESC LIMIT 150').bind(cutoff).all();
      return reply({ok:true,configured:true,retentionDays:RETENTION_DAYS,posts:(result.results||[]).map(sortKey)});
    } catch(e) {console.error('Tribun database read failed',String(e).slice(0,300));return fail('Tribün verileri şu an alınamadı. Veritabanı tablolarını kontrol edin.',503);}
  }
  if (request.method!=='POST') return fail('Bu işlem desteklenmiyor.',405);
  if (!env?.TRIBUN_DB || !env?.TRIBUN_WRITE_KEY) return fail('Takım paylaşımı henüz etkinleştirilmedi.',503);
  if (!sameOrigin(request)) return fail('Farklı siteden gönderim kabul edilmiyor.',403);
  if ((request.headers.get('content-type')||'').split(';')[0].trim() !== 'application/json') return fail('JSON formatı gerekli.',415);
  const len=Number(request.headers.get('content-length')||0);
  if (len>5000) return fail('Mesaj fazla büyük.',413);
  if (!equalsSafe(request.headers.get('X-Team-Key'),env.TRIBUN_WRITE_KEY)) return fail('Takım şifresi yanlış.',403);
  let content;
  try { content=await request.text(); if(content.length>5000) return fail('Mesaj fazla büyük.',413); content=JSON.parse(content); }
  catch {return fail('Mesaj okunamadı.',400);}
  const result=validatePost(content);
  if (!result.ok) return fail(result.message,400);
  try {
    const now=Date.now(), cutoff=cutoffAt(now);
    await prune(env.TRIBUN_DB,cutoff);
    // Simple nickname throttle; the shared key is not per-person authentication.
    const threshold=new Date(now-2*60*1000).toISOString();
    const recent=await env.TRIBUN_DB.prepare('SELECT COUNT(*) AS n FROM tribune_posts WHERE author = ? AND created_at >= ?').bind(result.author,threshold).first();
    if (Number(recent?.n||0)>=3) return fail('Bu rumuzla 2 dakika içinde en fazla 3 mesaj gönderilebilir.',429);
    if (result.parentId?.startsWith('p_')) {
      const parent=await env.TRIBUN_DB.prepare('SELECT id FROM tribune_posts WHERE id = ? AND parent_id IS NULL AND created_at >= ?').bind(result.parentId,cutoff).first();
      if (!parent?.id) return fail('Bu paylaşım artık bulunamıyor.',404);
    }
    const id=`p_${crypto.randomUUID()}`;
    const createdAt=new Date(now).toISOString();
    await env.TRIBUN_DB.prepare('INSERT INTO tribune_posts (id, author, body, parent_id, created_at) VALUES (?,?,?,?,?)').bind(id,result.author,result.body,result.parentId,createdAt).run();
    return reply({ok:true,post:{id,author:result.author,body:result.body,parentId:result.parentId,createdAt,type:result.parentId?'reply':'community'},retentionDays:RETENTION_DAYS},201);
  } catch(e) {console.error('Tribun database write failed',String(e).slice(0,300));return fail('Mesaj kaydedilemedi. Veritabanı bağlantısını kontrol edin.',503);}
}
