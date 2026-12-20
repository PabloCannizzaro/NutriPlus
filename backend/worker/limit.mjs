import {env} from 'cloudflare:workers'
export const rateLimit=({limit,windowMs,message})=>async(req,res,next)=>{
  const ip=req.headers['cf-connecting-ip']
  if(!ip)return res.sendStatus(403)
  const ns=env.NUTRI_LIMITS
  const instance=ns.get(ns.idFromName(limit+':'+ip))
  const result=await instance.fetch('https://quota.internal/'+windowMs+'/'+limit)
  if(result.status===204)return next()
  res.set('Retry-After',String(Math.ceil(windowMs/1000))).status(429).json(message||{error:{code:'RATE_LIMITED',message:'Probá más tarde.'}})
}
