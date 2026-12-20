import {env} from 'cloudflare:workers'
import pg from 'pg'
import {AsyncLocalStorage} from 'node:async_hooks'
const storage=new AsyncLocalStorage()
pg.types.setTypeParser(20,Number)
pg.types.setTypeParser(1700,Number)
export async function scoped(work){
  const scope={}
  return storage.run(scope,async()=>{try{return await work()}finally{if(scope.pool)await scope.pool.end()}})
}
export function getPool(){
  const scope=storage.getStore()
  if(!scope)throw Error('Missing request context')
  if(!scope.pool){
    scope.pool=new pg.Pool({connectionString:env.NUTRI_DB.connectionString,connectionTimeoutMillis:10000,max:3,idleTimeoutMillis:0})
    scope.pool.on('error',()=>console.error('PostgreSQL connection closed'))
  }
  return scope.pool
}
export async function execute(sql,params=[],executor=getPool()){return executor.query(sql,[...params])}
export async function rows(...args){return (await execute(...args)).rows}
export async function inTransaction(work){
  const c=await getPool().connect()
  try{await c.query('BEGIN');const result=await work(c);await c.query('COMMIT');return result}
  catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}

