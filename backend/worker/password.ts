import bcrypt from 'npm:bcryptjs@3.0.3'
import { Buffer } from 'node:buffer'
Deno.serve(async req=>{
  // Supabase verifies the JWT signature before dispatch. Refuse end-user tokens.
  const token=req.headers.get("authorization")?.match(/^Bearer ([\w.-]+)$/i)?.[1]
  let claims
  try{claims=JSON.parse(Buffer.from(token!.split('.')[1], 'base64url').toString('utf8'))}catch{}
  if(req.method!=='POST'||claims?.role!=='service_role'||claims?.ref!=='jhyecjrjfzrqhdewwfqm'||claims?.iss!=='supabase'||claims?.exp*1000<=Date.now())return new Response(null,{status:403})
  try {
    const {op,password,arg}=await req.json()
    if(typeof password!=='string'||!password.length||password.length>72) throw Error()
    let result
    if(op==='hash'&&Number.isInteger(arg)&&arg>=10&&arg<=15) result=await bcrypt.hash(password,arg)
    else if(op==='compare'&&typeof arg==='string'&&arg.length===60) result=await bcrypt.compare(password,arg)
    else throw Error()
    return Response.json({result},{headers:{'Cache-Control':'no-store'}})
  }catch{return new Response(null,{status:400})}
})

