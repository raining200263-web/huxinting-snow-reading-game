// Original canvas brush: soft ink edges, dry bristles and pressure/speed variation.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const stamps=new Map();
function random(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function stamp(variant=0){
 if(stamps.has(variant))return stamps.get(variant);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=80;const c=canvas.getContext('2d'),r=random(1632+variant*731);
 const gradient=c.createRadialGradient(39,39,2,40,40,37);gradient.addColorStop(0,'rgba(22,30,30,.92)');gradient.addColorStop(.48,'rgba(26,35,35,.87)');gradient.addColorStop(.73,'rgba(41,49,47,.51)');gradient.addColorStop(.89,'rgba(56,62,55,.12)');gradient.addColorStop(1,'rgba(56,62,55,0)');
 c.fillStyle=gradient;c.beginPath();for(let i=0;i<48;i++){const a=i/48*Math.PI*2,radius=34+r()*5;const x=40+Math.cos(a)*radius,y=40+Math.sin(a)*radius;i?c.lineTo(x,y):c.moveTo(x,y);}c.closePath();c.fill();
 c.globalCompositeOperation='destination-out';for(let i=0;i<26;i++){c.fillStyle=`rgba(0,0,0,${.08+r()*.25})`;c.fillRect(12+r()*56,10+r()*60,.4+r()*.75,2+r()*9);}c.globalCompositeOperation='source-over';stamps.set(variant,canvas);return canvas;
}
function samplesFor(points,sx,sy){
 const p=points.map(v=>({...v,x:v.x*sx,y:v.y*sy})),samples=[];let total=0;
 const lengths=[];for(let i=1;i<p.length;i++){const d=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);lengths.push(d);total+=d;}
 if(total<.01)return[];const spacing=Math.max(2.4,total/650);let walked=0;
 for(let i=0;i<p.length-1;i++){
  const a=p[i],b=p[i+1],before=p[Math.max(0,i-1)],after=p[Math.min(p.length-1,i+2)],len=lengths[i],steps=Math.max(1,Math.ceil(len/spacing));
  const speed=(a.t!=null&&b.t!=null)?len/Math.max(8,b.t-a.t):.45;
  for(let k=0;k<steps;k++){
   const t=k/steps,t2=t*t,t3=t2*t;
   const cat=(q0,q1,q2,q3)=>.5*((2*q1)+(-q0+q2)*t+(2*q0-5*q1+4*q2-q3)*t2+(-q0+3*q1-3*q2+q3)*t3);
   samples.push({x:cat(before.x,a.x,b.x,after.x),y:cat(before.y,a.y,b.y,after.y),angle:Math.atan2(b.y-a.y,b.x-a.x),progress:(walked+len*t)/total,pressure:clamp((a.p??.5)*(1-t)+(b.p??.5)*t,.08,1),density:clamp(1-speed*.25,.34,1)});
  }walked+=len;
 }
 samples.push({...p.at(-1),angle:samples.at(-1)?.angle||0,progress:1,pressure:p.at(-1).p??.5,density:.65});return samples;
}
export function paintInkStroke(ctx,points,{width=8,scaleX=1,scaleY=1,seed=0,transparent=false}={}){
 if(points.length<2)return;const samples=samplesFor(points,scaleX,scaleY),rng=random(seed+Math.round(points[0].x*7381+points[0].y*1319));
 ctx.save();
 for(let i=0;i<samples.length;i++){
  const p=samples[i],taper=.33+.67*Math.pow(Math.sin(Math.PI*p.progress),.28),size=width*(.65+p.pressure*.8)*(.65+p.density*.4)*taper;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle-.42);
  ctx.globalAlpha=.055*p.density;ctx.drawImage(stamp(i%4),-size*1.25,-size*.95,size*2.5,size*1.9);
  ctx.globalAlpha=(.30+.17*p.density)*( .9+rng()*.13);ctx.drawImage(stamp((i+seed)%4),-size*.69,-size*.48,size*1.38,size*.96);ctx.restore();
 }
 // Sparse broken bristles leave paper visible through the darker ink.
 ctx.lineCap='round';for(let f=0;f<3;f++){
  ctx.beginPath();let connected=false;for(let i=0;i<samples.length;i++){
   const p=samples[i],offset=(f-1)*width*.12+Math.sin(i*.11+f)*width*.025;
   const x=p.x-Math.sin(p.angle)*offset,y=p.y+Math.cos(p.angle)*offset;
   if(i%17>10||p.progress<.12||p.progress>.9){connected=false;continue;}
   connected?ctx.lineTo(x,y):ctx.moveTo(x,y);connected=true;
  }
  if(transparent){ctx.globalCompositeOperation='destination-out';ctx.strokeStyle='rgba(0,0,0,.20)';}else ctx.strokeStyle='rgba(240,237,224,.24)';
  ctx.globalAlpha=1;ctx.lineWidth=.4+f*.15;ctx.stroke();
 }
 ctx.restore();
}
export function paintInkDot(ctx,p,{radius=7,scaleX=1,scaleY=1}={}){
 const x=p.x*scaleX,y=p.y*scaleY,rng=random(Math.round(x*97+y*31)+1632);ctx.save();ctx.translate(x,y);ctx.rotate(-.4);
 ctx.globalAlpha=.12;ctx.drawImage(stamp(2),-radius*1.5,-radius*1.1,radius*3,radius*2.2);
 ctx.globalAlpha=.88;ctx.drawImage(stamp(1),-radius,-radius*.7,radius*2,radius*1.4);
 ctx.fillStyle='rgba(24,33,32,.67)';ctx.beginPath();for(let i=0;i<16;i++){const a=i/16*Math.PI*2,r=radius*(.38+rng()*.12),xx=Math.cos(a)*r,yy=Math.sin(a)*r*.7;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();ctx.fill();ctx.restore();
}
export function washPaper(ctx,a,b,{width=210,scaleX=1200,scaleY=680}={}){
 const x1=a.x*scaleX,y1=a.y*scaleY,x2=b.x*scaleX,y2=b.y*scaleY,steps=Math.max(1,Math.ceil(Math.hypot(x2-x1,y2-y1)/18));
 ctx.save();ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=.42;for(let i=0;i<=steps;i++){const t=i/steps;ctx.drawImage(stamp(i%4),x1+(x2-x1)*t-width/2,y1+(y2-y1)*t-width/2,width,width);}ctx.restore();
}
