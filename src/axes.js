function knots(lod){
 const a=[0]
 for(let x=0;x<31000;){
   x+=lod*(x<260?2.75:x<970?4.5:x<1760?10:x<3400?24:Math.max(32,x*.036))
   a.push(x)
 }
 return [...a.slice(1).reverse().map(x=>-x),...a]
}
export function axes(small){
 const axis=knots(small?1.98:1.155)
 // More samples across the narrow band of moving breakers. Keep the
 // inland grid identical to the dry terrain at the edge of tidal pools.
 const beachGrid=[]
 for(let i=0;i<axis.length;i++){
   const x=axis[i],step=axis[i+1]-x
   beachGrid.push(x)
   if(x>680&&x<1190){
     const parts=x<1020?4:2
     for(let j=1;j<parts;j++)beachGrid.push(x+j*step/parts)
   }
 }
 return {axis,beachGrid}
}
