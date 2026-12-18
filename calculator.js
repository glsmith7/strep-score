"use strict";

// Fine AM, Nizet V, Mandl KD. Arch Intern Med. 2012;172:847–852.
// Table 4 age-by-predictor counts aggregated by the untruncated McIsaac score.
// Each pair is [GAS-positive, total tested]; score index = score + 1.
const strata = [[258,3825],[1776,20477],[6450,47015],[13526,58585],[17421,46989],[13054,24815],[3528,5164]];
const totals = strata.reduce(([p,n],[sp,sn]) => [p+sp,n+sn],[0,0]);
const prevalenceScenarios = [5,10,15,20,25,30,40,50];
const criteria = [
  {id:"fever",label:"Fever >38 °C",positive:1},
  {id:"cough",label:"Cough",positive:0},
  {id:"nodes",label:"Tender anterior cervical lymph nodes",positive:1},
  {id:"tonsils",label:"Tonsillar swelling or exudate",positive:1}
];
const ageNames = {"1":"3–14 years","0":"15–44 years","-1":"45 years or older"};
const byId = id => document.getElementById(id);
const form = byId("form");
const copyModes = {"copy-all":"all","copy-text":"text","copy-short":"short","download-word":"word"};
const percent = proportion => (proportion*100).toFixed(1)+"%";
const signed = n => n>0 ? "+"+n : n<0 ? "−"+Math.abs(n) : "0";
const source = "Fine et al. (2012), Table 4. https://doi.org/10.1001/archinternmed.2012.950";
const assumption = "Prevalence is the pre-score proportion testing positive in a comparable acute sore throat population; age is already included in the score. Estimates assume transportable likelihood ratios.";
let result = null;
let highlightTimer;

function scoreFor(age, answers) {
  if (![-1,0,1].includes(age) || answers.length!==4 || answers.some(n=>n!==0&&n!==1)) return null;
  return age+answers.reduce((sum,n)=>sum+n,0);
}

function estimateForScore(score) {
  if (!Number.isInteger(score) || score< -1 || score>5) return null;
  const [positive,total] = strata[score+1];
  const [allPositive,allTotal] = totals;
  const lr = (positive/allPositive)/((total-positive)/(allTotal-allPositive));
  return {score,positive,total,lr,observed:positive/total};
}

function probability(prevalence,lr) {
  const p=prevalence/100;
  if (!Number.isFinite(p) || p<0 || p>1 || !Number.isFinite(lr) || lr<=0) return null;
  return p*lr/(1-p+p*lr);
}

function getInterpretation(score) {
  return score<=1
    ? "Lower clinical score: routine GAS testing may not be helpful in otherwise low-risk presentations. Consider clinical context and exceptions."
    : "Consider microbiological testing when clinically appropriate. Use local guidance and risk factors rather than treating solely on the score.";
}

function clearCopyStatus() {
  clearTimeout(highlightTimer);
  for (const id of Object.keys(copyModes)) byId(id).classList.remove("copied");
  byId("copy-status").textContent="";
}

function getCustom() {
  const input=byId("custom-prevalence");
  if (input.value==="" && !input.validity.badInput) return {value:null,message:""};
  const n=input.valueAsNumber;
  if (!input.validity.valid || !Number.isFinite(n) || n<0.1 || n>99.9)
    return {value:null,message:"Enter a prevalence from 0.1% to 99.9% in increments of 0.1."};
  return {value:n,message:""};
}

function renderCustom() {
  clearCopyStatus();
  const custom=getCustom();
  byId("custom-prevalence").setAttribute("aria-invalid",String(!!custom.message));
  byId("custom-result").textContent=!result ? "" : custom.message ||
    (custom.value===null ? "" : "Estimated probability at "+custom.value+"% prevalence: "+percent(probability(custom.value,result.lr)));
}

function render() {
  clearCopyStatus();
  const ageValue=byId("age").value;
  const answers=criteria.map(({id})=>{
    const selected=form.querySelector('input[name="'+id+'"]:checked');
    return selected?Number(selected.value):null;
  });
  const age=ageValue in ageNames?Number(ageValue):null;
  const score=scoreFor(age,answers);
  result=score===null?null:{...estimateForScore(score),age,answers};
  byId("results").hidden=!result;
  for (const id of Object.keys(copyModes)) byId(id).disabled=!result;
  const answered=(age!==null?1:0)+answers.filter(n=>n!==null).length;
  byId("progress").hidden=!!result;
  byId("progress").textContent=ageValue==="under3"
    ?"Not applicable to children younger than 3 years."
    :answered+" of 5 criteria answered.";
  if (!result) {
    for(const id of ["score","lr","observed","interpretation","custom-result"]) byId(id).textContent="";
    byId("risk-rows").replaceChildren();
    return;
  }
  byId("score").textContent=String(result.score);
  byId("lr").textContent=result.lr.toFixed(2);
  byId("observed").textContent=percent(result.observed)+" ("+result.positive.toLocaleString("en-CA")+"/"+result.total.toLocaleString("en-CA")+")";
  byId("interpretation").textContent=getInterpretation(score);
  byId("risk-rows").replaceChildren(...prevalenceScenarios.map(p=>{
    const row=document.createElement("tr");
    row.insertCell().textContent=p+"%";
    row.insertCell().textContent=percent(probability(p,result.lr));
    return row;
  }));
  renderCustom();
}

function report(mode) {
  const date=new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"long",year:"numeric"}).format(new Date());
  const rows=[];
  const line=(text,bold=false,size=11,color="#16303a")=>rows.push({text,bold,size,color,after:3});
  line("Strep throat screening · Modified Centor (McIsaac)",true,12);
  line("Date: "+date);
  line("Score: "+result.score,true,16,"#075e59");
  line("Likelihood ratio: "+result.lr.toFixed(2));
  line("Validation cohort GAS positivity: "+percent(result.observed)+" ("+result.positive+"/"+result.total+")");
  line(getInterpretation(result.score));
  const custom=getCustom().value;
  if (custom!==null) line("At "+custom+"% assumed prevalence: "+percent(probability(custom,result.lr))+" estimated GAS positivity");
  if (mode!=="short") {
    line("Clinical findings",true);
    line("Age: "+ageNames[result.age]+" ("+signed(result.age)+")");
    criteria.forEach((c,i)=>line(c.label+": "+(result.answers[i]===c.positive?"Yes":"No")+" ("+signed(result.answers[i])+")"));
    line("Estimated probability of GAS positivity by assumed prevalence",true);
    prevalenceScenarios.forEach(p=>line((p+"%").padEnd(8," ")+"\t"+percent(probability(p,result.lr))));
  }
  line(assumption,false,10,"#425861");
  line(source,false,10,"#425861");
  return rows;
}

function copyResult(mode,button) {
  if (!result) return;
  clearCopyStatus();
  const rows=report(mode);
  if (mode==="word") {
    if (typeof saveWordReport!=="function") {
      byId("copy-status").textContent="Word export unavailable. Use Copy all instead.";
      return;
    }
    saveWordReport(rows,"strep-score-results.rtf");
    byId("copy-status").textContent="Word file downloaded.";
    return;
  }
  const plain=rows.map(row=>row.text).join("\r\n");
  const rich=document.createElement("div");
  rich.style.cssText="font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#16303a";
  for(const row of rows) {
    const p=document.createElement("p");
    p.style.cssText="margin:0 0 3pt;font-size:"+row.size+"pt;color:"+row.color+(row.bold?";font-weight:bold":"");
    p.textContent=row.text;
    rich.append(p);
  }
  // For full rich-text export, replace the tab-separated scenario lines with a real table.
  if(mode==="all") {
    const entries=[...rich.children].filter(p=>p.textContent.includes("\t"));
    if(entries.length) {
      const table=document.createElement("table");
      table.style.cssText="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt";
      const header=table.insertRow();
      for(const title of ["Assumed prevalence","Estimated probability"]) {
        const cell=document.createElement("th");
        cell.textContent=title;cell.style.cssText="padding:4pt 8pt;text-align:left;background:#eef3f5;border-bottom:1px solid #cad8dc";header.append(cell);
      }
      for(const entry of entries) {
        const row=table.insertRow();
        for(const value of entry.textContent.split("\t")) {
          const cell=row.insertCell();cell.textContent=value.trim();cell.style.cssText="padding:3pt 8pt;border-bottom:1px solid #cad8dc";
        }
      }
      entries[0].before(table);entries.forEach(p=>p.remove());
    }
  }
  let copied=false;
  function onCopy(event) {
    if(!event.clipboardData)return;
    event.clipboardData.setData("text/plain",plain);
    if(mode!=="text")event.clipboardData.setData("text/html",rich.outerHTML);
    event.preventDefault();copied=true;
  }
  document.addEventListener("copy",onCopy);
  try {document.execCommand("copy");} catch { /* Clipboard may be unavailable. */ }
  finally {document.removeEventListener("copy",onCopy);}
  if(copied) {
    button.classList.add("copied");
    highlightTimer=setTimeout(()=>button.classList.remove("copied"),1200);
  }
  byId("copy-status").textContent=copied?"Copied.":"Copy unavailable. Select the results and copy manually.";
}

form.addEventListener("input",render);
form.addEventListener("change",render);
form.addEventListener("submit",event=>event.preventDefault());
form.addEventListener("reset",()=>{
  byId("custom-prevalence").value="";
  queueMicrotask(render);
});
byId("custom-prevalence").addEventListener("input",renderCustom);
byId("custom-prevalence").addEventListener("change",renderCustom);
for(const [id,mode] of Object.entries(copyModes)) {
  const button=byId(id);
  button.addEventListener("click",()=>copyResult(mode,button));
}
render();
