export class GoogleGenAI{
  constructor({apiKey}){
    this.models={generateContent:async({model,contents,config})=>{
      const {systemInstruction,httpOptions,...generationConfig}=config
      const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model.replace(/^models\//,''))+':generateContent'
      const r=await fetch(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(httpOptions.timeout),
        headers:{'x-goog-api-key':apiKey,'Content-Type':'application/json'},
        body:JSON.stringify({contents,systemInstruction:{parts:[{text:systemInstruction}]},generationConfig})})
      if(!r.ok)throw Object.assign(Error('Gemini HTTP '+r.status),{status:r.status})
      const result=await r.json()
      result.text=result.candidates?.[0]?.content?.parts?.filter(x=>!x.thought).map(x=>x.text||'').join('')
      return result
    }}
  }
}
