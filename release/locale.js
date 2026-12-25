const locales=new Map()
window.TapLocale=lang=>{
 const name=lang==='zh-CN'?'zh-CN':'en'
 if(!locales.has(name))locales.set(name,fetch('locales/'+name+'.json').then(res=>{
  if(!res.ok)throw Error('Language pack '+name)
  return res.json()
 }))
 return locales.get(name)
}
