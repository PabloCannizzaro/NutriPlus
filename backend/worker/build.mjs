import {build} from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {builtinModules} from 'node:module'
const here=path.resolve('worker')
const source=file=>fs.readFileSync(file,'utf8')
const opts={bundle:true,format:'esm',platform:'node',conditions:['workerd'],target:'es2022',minify:true,write:false,
  external:['cloudflare:*','pg-native'],entryPoints:['worker/index.mjs'],
  banner:{js:"import {createRequire as makeRequire} from 'node:module'; const require=makeRequire(\"/index.mjs\");"},
  alias:{'@google/genai':here+'/gemini.mjs','express-rate-limit':here+'/limit.mjs',bcryptjs:here+'/credentials.mjs'},
  plugins:[{name:'workers',setup(b){
    b.onResolve({filter:/db\/pool\.js$/},()=>({path:here+'/pool.mjs'}))
    b.onLoad({filter:/config[\\/]env\.ts$/},({path})=>({loader:'ts',contents:source(path).replace(/^import dotenv.*$|^dotenv\.config.*$/gm,'')}))
    b.onLoad({filter:/storage[\\/]meal-photos\.ts$/},({path})=>({loader:'ts',contents:source(path).replace('redirect:"error"','redirect:"manual"')}))
    b.onLoad({filter:/middleware[\\/]errors\.ts$/},({path})=>({loader:'ts',contents:source(path).replace(/const safeError = .+;/,'const safeError = normalized.code;')}))
    b.onLoad({filter:/storage[\\/]images\.ts$/},({path})=>({loader:'ts',contents:source(path).split('  const directory = uploadDirectory();')[0]+
      '  return {path:null,mimeType}; } export async function removeTemporaryImage(){}'}))
  }}]}
const result=await build(opts)
const code=result.outputFiles[0].contents
fs.writeFileSync('worker/dist.mjs',code)
fs.writeFileSync('worker/dist.gz',gzipSync(code,{level:9}))
console.log(code.length,fs.statSync('worker/dist.gz').size)
