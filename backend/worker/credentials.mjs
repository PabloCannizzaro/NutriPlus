// Password work runs on the existing private Supabase project.
async function run(op,password,arg) {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY
  const base=process.env.SUPABASE_URL.replace(/\/$/,'')
  if(base!=='https://jhyecjrjfzrqhdewwfqm.supabase.co'||!key) throw Error('Invalid project')
  const r=await fetch(base+'/functions/v1/nutriplus-password',{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),
    headers:{'content-type':'application/json',apikey:key,authorization:'Bearer '+key},
    body:JSON.stringify({op,password,arg})
  })
  if(!r.ok) throw Error('Password service unavailable')
  const {result}=await r.json()
  if(op==='compare' ? typeof result!=='boolean' : typeof result!=='string'||result.length!==60) throw Error('Password service response')
  return result
}
export default {compare:(p,h)=>run('compare',p,h),hash:(p,n)=>run('hash',p,n)}
