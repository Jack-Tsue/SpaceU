export function showCredits(lang) {
 const zh=lang==='zh'
 if(document.getElementById('credits-pane')) return
 const pane=document.createElement('dialog')
 pane.id='credits-pane'
 pane.style.cssText='padding:22px;box-sizing:border-box;max-width:min(520px,80vw);max-height:66vh;overflow:auto;overscroll-behavior:contain;border-radius:18px;color:#edf3fa;background:rgba(13,22,34,.98);border:1px solid #8596ad66;line-height:1.55;font:14px/1.55 -apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere;touch-action:pan-y;z-index:80'
 const title=document.createElement('strong')
 title.textContent=zh?'SpaceU · 制作与素材':'SpaceU · Credits'
 const copy=document.createElement('div')
 copy.style.cssText='margin:16px 0;white-space:pre-line;opacity:.87;touch-action:pan-y'
 copy.textContent=(zh?'独立制作的飞行模拟游戏，与 SpaceX 及素材作者无官方关联。飞行数据与任务经过简化。':'An independent flight game. No affiliation with SpaceX or the artists. Missions and telemetry are simplified.')+'\n\n'+
 'NOAA NODD · USGS 3DEP · NASA / JSC ISS067-E-373247\n\n'+/*@desktop*/
 'Contains modified Copernicus Sentinel data (2026) · Sentinel-2 L2A, 14RPP · Element 84 / AWS\n'+
 'NASA GIBS / EOSDIS · MODIS Terra\nNASA Earth Observatory · Blue Marble Next Generation and Black Marble (2016) · Suomi NPP VIIRS · Miguel Román and Joshua Stevens\n\n'+/*@end*/
 'SpaceX’s Starbase — 2023-09-13\n© SpaceFrom.Space · CC BY 2.0\nhttps://commons.wikimedia.org/wiki/File:SpaceX%27s_Starbase_-_2023-09-13_(53343662904).jpg\nhttps://creativecommons.org/licenses/by/2.0/\n'+(zh?'旋转、定位、裁切、调色与混合。':'Reprojected, rotated, cropped, recolored and blended.')+'\n\n'+
 'SpaceX Starship Block 3 · Clarence365\nhttps://sketchfab.com/3d-models/spacex-starship-block-3-6f6c6f88a3eb4b4d822fdca66733fbb2\n\nSpaceX Starship Superheavy V3 · Ijsz23\nhttps://sketchfab.com/3d-models/spacex-starship-superheavy-v3-12c91924d743465aac22f29ad8ba2e45\nCC BY 4.0 · https://creativecommons.org/licenses/by/4.0/\n'+(zh?'选取部分网格、减面、重新着色并调整安装位置。':'Selected parts simplified, recolored and repositioned for real-time rendering.')+'\n\nThree.js · MIT · © three.js authors'
 const btn=document.createElement('button')
 btn.type='button'
 btn.style.cssText='text-indent:0;position:sticky;bottom:0;width:100%;background:#daecff;color:#101a28;border:none;border-radius:24px;padding:12px;cursor:pointer;font:inherit;pointer-events:auto'
 btn.textContent=zh?'返回':'Back'
 btn.onclick=()=>pane.close()
 pane.addEventListener('close',()=>pane.remove(),{once:true})
 pane.append(title,copy,btn);document.body.append(pane);pane.showModal()
}
