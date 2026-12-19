"use strict";
// The unit of time is a year. Costs are expressed relative to never reporting.
const rate = .10;
function normal(z) {
  // Abramowitz & Stegun 26.2.17. Evaluate the small tail directly.
  const t = 1/(1+.2316419*Math.abs(z));
  const tail = Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return z<0 ? tail : 1-tail;
}
function scenario(x, K, s, mu, annualCost=0) {
  const k = K - annualCost/rate;
  const m = mu-s*s/2, beta = (Math.sqrt(m*m+2*rate*s*s)-m)/(s*s);
  const h = Math.max(0,k*beta/(beta-1));
  const value = x>=h ? x-k : (h-k)*Math.pow(x/h,beta);
  function cdf(t) {
    if(x>=h) return 1;
    if(!x || !t) return 0;
    const a = Math.log(h/x), den = s*Math.sqrt(t);
    const y = normal((m*t-a)/den)+Math.exp(2*m*a/(s*s))*normal((-m*t-a)/den);
    return Math.min(1,Math.max(0,y));
  }
  return {K,k,h,beta,value,flex:Math.max(0,value-Math.max(0,x-k)),cdf};
}
const el = id => document.getElementById(id);
const fields = ['risk','riskB','resolution','silence','cost','benefit','loss','vol','drift'];
function pct(y) {
  if(y===0 || y===1) return (100*y)+'%';
  if(y<.0005) return 'under 0.1%';
  if(y>.9995) return 'over 99.9%';
  return (100*y).toFixed(1)+'%';
}
function draw(a,b,t) {
  const clip = el('plot').getBoundingClientRect().width < 480;
  const W = clip ? 409 : 600, H = clip ? 242 : 268;
  const left = clip?47:54, right=W-22, top=13, bottom=H-33;
  const X = i => +(left+(right-left)*i/24).toFixed(2);
  const Y = y => +(bottom-(bottom-top)*y).toFixed(2);
  let svg = '<g fill="#44546b" font-size="'+(clip?14:15)+'">';
  for(let i=0;i<=4;i++) {
    const y = Y(i/4);
    svg+='<path stroke="#c2cdd9" stroke-width="1" d="M'+left+' '+y+'H'+right+'"/><text text-anchor="end" x="'+(left-9)+'" y="'+(y+5)+'">'+(i*25)+'%</text><text x="'+X(6*i)+'" y="'+(bottom+25)+'" text-anchor="middle">'+(i*6)+' mo</text>';
  }
  svg+='</g>';
  for (const M of [a,b]) {
    const color=M===a?'#224dbd':'#152139';
    let path='';
    for(let i=0;i<=240;i++) path+=(i?'L':'M')+X(i/10)+','+Y(M.cdf(i/120));
    svg+='<path fill="none" stroke="'+color+'" stroke-width="3" '+(M===b?'stroke-dasharray="7 5"':'')+' d="'+path+'"/>';
  }
  svg+='<path stroke="#62748e" stroke-width="1" stroke-dasharray="3 4" d="M'+X(t)+' '+top+'V'+bottom+'"/>';
  for(const M of [a,b]) {
    svg+='<circle cx="'+X(t)+'" cy="'+Y(M.cdf(t/12))+'" r="'+(M===a?5.5:4)+'" fill="'+(M===a?'#224dbd':'#152139')+'" stroke="#eff2f7" stroke-width="1.7"/>';
  }
  el('plot').setAttribute('viewBox','0 0 '+W+' '+H);
  el('plot').innerHTML=svg;
}
function calculate() {
  const [q,qB,p,w,c,b,l,v,d]=fields.map(id=>+el(id).value);
  const t=+el('horizon').value;
  fields.forEach((id,i)=>{
    const suffix=([0,1,2,7,8].includes(i)?'%':'');
    const reading=el(id).value.replace('-','−')+suffix;
    el(id).parentNode.querySelector('output').textContent=reading;
    el(id).setAttribute('aria-valuetext',reading+(suffix?'':' utility units'+(i===3?' per year':'')));
  });
  const label=t===0?'time zero':t+(t===1?' month':' months');
  el('time').textContent=label;
  el('horizon').setAttribute('aria-valuetext',label);
  const x=p*b/100;
  const model=risk=>scenario(x,c+risk*l/100,v/100,d/100,w);
  const A=model(q), B=model(qB);
  draw(A,B,t);
  const intro=t===0?'At time zero':'By month '+t;
  el('comparison').textContent=intro+', the model gives '+pct(A.cdf(t/12))+' for A and '+pct(B.cdf(t/12))+' for B.';
  const same=A.h===B.h || (x>=A.h && x>=B.h) || x===0;
  let reading='';
  if(x>=A.h && x>=B.h) reading='Both scenarios favor speaking up immediately. The curves overlap at 100%.';
  else if(x===0 && x<A.h && x<B.h) reading='A benefit that starts at zero stays there in this model. Neither threshold can be reached.';
  else if(same) reading='Both scenarios have the same reporting threshold. Their curves overlap.';
  else {
    const lower=A.h<B.h?'A':'B', upper=lower==='A'?'B':'A';
    const M=lower==='A'?A:B;
    if(x>=M.h) reading=lower+' favors reporting immediately. In '+upper+', the option to wait is worth more today.';
    else if(x>M.k) reading='In '+lower+', reporting already has a positive payoff relative to permanent silence. Waiting for better information is still worth more today.';
    else reading='Both scenarios favor waiting today. The lower risk in '+lower+' means a smaller improvement in prospects can prompt a report.';
  }
  el('interpretation').textContent=reading;
  const row=(name,get)=>'<tr><th scope="row">'+name+'</th>'+[A,B].map(M=>'<td>'+get(M).toFixed(2).replace('-','−')+'</td>').join('')+'</tr>';
  el('rows').innerHTML=row('Expected benefit',()=>x)+row('Expected cost of reporting',M=>M.K)+row('Cost of permanent silence',()=>w/rate)+row('Reporting now vs. permanent silence',M=>x-M.k)+row('Reporting threshold',M=>M.h)+row('Value of flexibility',M=>M.flex);
}
el('controls').addEventListener('input',calculate);
el('controls').addEventListener('reset',()=>{el('horizon').value=el('horizon').defaultValue;requestAnimationFrame(calculate)});
el('horizon').addEventListener('input',calculate);
window.addEventListener('resize',calculate);
window.addEventListener('pageshow',calculate);
function showNote(){
  const target=el(location.hash.slice(1));
  if(target && target.tagName==='DETAILS') {
    target.open=true;
    target.scrollIntoView();
  }
}
window.addEventListener('hashchange',showNote);
showNote();
calculate();
