import {DurableObject} from 'cloudflare:workers'
import {httpServerHandler} from 'cloudflare:node'
import {createServer} from 'node:http'
import {createApp} from '../src/app.ts'
import {scoped} from './pool.mjs'
import {closeDueDays} from '../src/jobs/daily-close.ts'
import {cleanupExpiredDrafts} from '../src/modules/meals/meals.service.ts'
import {cleanupPhotos} from '../src/storage/meal-photos.ts'
export class Quota extends DurableObject {
  async fetch(req){
    const [,ms,limit]=new URL(req.url).pathname.split('/').map(Number)
    const sql=this.ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS quota (id INTEGER PRIMARY KEY, expires INTEGER, hits INTEGER)')
    const now=Date.now()
    const [r]=sql.exec('SELECT expires,hits FROM quota WHERE id=1').toArray()
    if(!r||r.expires<=now)sql.exec('INSERT OR REPLACE INTO quota VALUES(1,?,1)',now+ms)
    else if(r.hits>=limit)return new Response(null,{status:429})
    else sql.exec('UPDATE quota SET hits=hits+1 WHERE id=1')
    return new Response(null,{status:204})
  }
}
const api=httpServerHandler(createServer(createApp()))
export default {
  async fetch(req,env,ctx){
    if(env.NODE_ENV!=='production'||!env.JWT_ACCESS_SECRET||!env.JWT_REFRESH_SECRET||!env.GEMINI_API_KEY||!env.NUTRI_DB||!env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_URL?.replace(/\/$/,'')!=='https://jhyecjrjfzrqhdewwfqm.supabase.co')return new Response(null,{status:503})
    return scoped(async()=>{
      const response=await api.fetch(req,env,ctx)
      response.headers.set('Cache-Control','private, no-store')
      return response
    })
  },
  async scheduled(){await scoped(async()=>{await closeDueDays();await cleanupExpiredDrafts();await cleanupPhotos()})}
}

