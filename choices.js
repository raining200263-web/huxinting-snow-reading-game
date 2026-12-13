// Keep original answer IDs while varying every displayed choice order.
export function shuffleChoices(options,answer,previous=[],counts=null,random=Math.random){
 if(!Array.isArray(options)||options.length<2||!Number.isInteger(answer)||answer<0||answer>=options.length)throw new Error('Invalid quiz choices');
 const last=Array.isArray(previous)?previous.indexOf(answer):-1;
 const slots=options.map((_,i)=>i).filter(i=>i!==last);
 const least=counts?Math.min(...slots.map(i=>counts[i]||0)):0;
 const candidates=counts?slots.filter(i=>(counts[i]||0)===least):slots;
 const slot=candidates[Math.floor(random()*candidates.length)];
 const order=options.map((text,index)=>({text,index})).filter(o=>o.index!==answer);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 order.splice(slot,0,{text:options[answer],index:answer});if(counts)counts[slot]=(counts[slot]||0)+1;
 return order;
}
