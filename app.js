const $ = id => document.getElementById(id);
let pyodide = null;
let lastResult = null;
let lastPayload = null;
let toastTimer = null;

const money = n => new Intl.NumberFormat("fr-FR",{minimumFractionDigits:3,maximumFractionDigits:3}).format(n);
const percent = n => new Intl.NumberFormat("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
function localISO(date){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");return `${y}-${m}-${d}`;}
function plusDays(days){const d=new Date();d.setDate(d.getDate()+days);return localISO(d);}
function showToast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2300);}
function showError(msg){$("errorBox").textContent=msg;$("errorBox").classList.remove("hidden");}
function clearError(){$("errorBox").classList.add("hidden");$("errorBox").textContent="";}

function addEffect(data={}){
 const tr=document.createElement("tr");
 tr.innerHTML=`
 <td><input class="effect-input ref" data-key="reference" aria-label="Référence de l'effet" placeholder="TR-001" value="${escapeAttr(data.reference||"")}"><input class="effect-input client" data-key="debtor" aria-label="Nom du client" placeholder="Nom du client" value="${escapeAttr(data.debtor||"")}"></td>
 <td><input class="effect-input" data-key="maturity" type="date" aria-label="Date d'échéance" value="${escapeAttr(data.maturity||"")}"></td>
 <td><input class="effect-input amount" data-key="nominal" type="number" min="0.001" step="0.001" aria-label="Valeur nominale" placeholder="0,000" value="${data.nominal??""}"></td>
 <td><input class="effect-input" data-key="bank_days" type="number" min="0" step="1" aria-label="Jours de banque, vide pour la valeur par défaut" placeholder="Défaut" value="${data.bank_days??""}"></td>
 <td><input class="effect-input" data-key="fixed_fee" type="number" min="0" step="0.001" aria-label="Commission fixe" placeholder="0,000" value="${data.fixed_fee??0}"></td>
 <td><button class="remove-effect" type="button" aria-label="Supprimer cet effet" title="Supprimer">×</button></td>`;
 tr.querySelector(".remove-effect").addEventListener("click",()=>{tr.remove();updateCounts();invalidateResults();});
 tr.querySelectorAll("input").forEach(inp=>inp.addEventListener("input",()=>invalidateResults()));
 $("effectsBody").appendChild(tr);updateCounts();invalidateResults();
}
function escapeAttr(s){return String(s).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");}
function updateCounts(){
 const count=$("effectsBody").querySelectorAll("tr").length;
 $("effectCount").textContent=count?`${count} effet${count>1?"s":""} saisi${count>1?"s":""}`:"Aucun effet ajouté";
 $("kpiCount").innerHTML=`${count} <small>effet(s)</small>`;
}
function collectPayload(){
 const effects=[...$("effectsBody").querySelectorAll("tr")].map(tr=>{
  const item={};tr.querySelectorAll("[data-key]").forEach(el=>item[el.dataset.key]=el.value);return item;
 });
 return {
  discount_date:$("discountDate").value,
  discount_rate:$("discountRate").value,
  bank_days:$("bankDays").value,
  time_rate:$("timeRate").value,
  proportional_rate:$("proportionalRate").value,
  vat_rate:$("vatRate").value,
  effects
 };
}
function invalidateResults(){
 // Les résultats ne sont pas effacés afin de conserver la dernière simulation, mais sont signalés comme à recalculer.
 if(lastResult){$("netStatus").textContent="Paramètres modifiés · recalcul requis";$("netStatus").style.color="#ffdca8";}
}
function setBar(id,value,total){
 const pct=total>0?Math.max(0,Math.min(100,value/total*100)):0;
 $(id).style.width=pct.toFixed(1)+"%";
}
function valueButton(value, key, rowIndex){
 return `<button type="button" class="calc-value" data-detail="${key}" data-row="${rowIndex}" title="Afficher la formule et l'application numérique">${["days","bank_days","duration"].includes(key)?String(value):key==="average_duration"?percent(value):money(value)}</button>`;
}
function renderResults(r){
 $("netValue").innerHTML=`${money(r.net)} <small>DT</small>`;
 $("netStatus").textContent=r.net>=0?"Simulation calculée":"Net négatif : vérifiez les données";
 $("netStatus").style.color="";
 $("sumDiscount").textContent=money(r.total_discount)+" DT";
 $("sumTime").textContent=money(r.total_time)+" DT";
 $("sumProp").textContent=money(r.total_proportional)+" DT";
 $("sumFixed").textContent=money(r.total_fixed)+" DT";
 $("sumVat").textContent=money(r.vat)+" DT";
 $("sumAgios").textContent=money(r.agios)+" DT";
 $("sumNominal").textContent=money(r.total_nominal)+" DT";
 $("sumEffects").textContent=String(r.rows.length);
 $("avgDuration").textContent=percent(r.average_duration)+" jours";
 $("realRate").textContent=r.real_rate===null?"—":percent(r.real_rate)+" %";
 const pc=v=>v===null?"—":percent(v)+" %";$("realRateHT").textContent=pc(r.real_rate_ht);$("realRateHTDays").textContent=pc(r.real_rate_ht_days);
 $("kpiNominal").innerHTML=`${money(r.total_nominal)} <small>DT</small>`;
 $("kpiAgios").innerHTML=`${money(r.agios)} <small>DT</small>`;
 $("kpiRate").innerHTML=`${r.real_rate===null?"—":percent(r.real_rate)} <small>%</small>`;
 $("agioShare").textContent=r.total_nominal>0?percent(r.agios/r.total_nominal*100)+" % du nominal":"—";
 setBar("barDiscount",r.total_discount,r.agios);setBar("barTime",r.total_time,r.agios);
 setBar("barProp",r.total_proportional,r.agios);setBar("barFixed",r.total_fixed,r.agios);setBar("barVat",r.vat,r.agios);

 const rows=r.rows.map((x,i)=>`<tr>
  <td><strong>${escapeHtml(x.reference)}</strong><br><span style="font-size:11px;color:#66738a">${escapeHtml(x.debtor)}</span></td>
  <td>${x.maturity}</td>
  <td>${valueButton(x.nominal,"nominal",i)}</td>
  <td>${valueButton(x.days,"days",i)}</td>
  <td>${valueButton(x.bank_days,"bank_days",i)}</td>
  <td>${valueButton(x.duration,"duration",i)}</td>
  <td>${valueButton(x.discount,"discount",i)}</td>
  <td>${valueButton(x.time_commission,"time_commission",i)}</td>
  <td>${valueButton(x.proportional_commission,"proportional_commission",i)}</td>
  <td>${valueButton(x.fixed_fee,"fixed_fee",i)}</td>
  <td>${valueButton(x.vat,"vat",i)}</td>
  <td>${valueButton(x.agios,"agios",i)}</td>
  <td><strong>${valueButton(x.net,"net",i)}</strong></td>
 </tr>`).join("");

 const totalCommission=r.total_time+r.total_proportional+r.total_fixed;
 $("resultTableWrap").innerHTML=`<table class="result-table">
 <thead><tr><th>Effet / Client</th><th>Échéance</th><th>Nominal</th><th>Jours n</th><th>J. banque</th><th>Durée N</th><th>Escompte</th><th>Com. temps</th><th>Com. prop.</th><th>Com. fixe</th><th>TVA</th><th>Agios</th><th>Net effet</th></tr></thead>
 <tbody>${rows}
 <tr class="result-total">
  <td colspan="2">TOTAL DU BORDEREAU</td>
  <td>${valueButton(r.total_nominal,"total_nominal","total")}</td>
  <td>—</td><td>—</td>
  <td>${valueButton(r.average_duration,"average_duration","total")}</td>
  <td>${valueButton(r.total_discount,"total_discount","total")}</td>
  <td>${valueButton(r.total_time,"total_time","total")}</td>
  <td>${valueButton(r.total_proportional,"total_proportional","total")}</td>
  <td>${valueButton(r.total_fixed,"total_fixed","total")}</td>
  <td>${valueButton(r.vat,"total_vat","total")}</td>
  <td>${valueButton(r.agios,"total_agios","total")}</td>
  <td>${valueButton(r.net,"total_net","total")}</td>
 </tr></tbody></table>`;
 $("exportCsv").disabled=false;$("printBtn").disabled=false;
}
function escapeHtml(s){return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#039;");}

function daysBetweenISO(startISO,endISO){
 const [sy,sm,sd]=startISO.split("-").map(Number);
 const [ey,em,ed]=endISO.split("-").map(Number);
 return Math.round((Date.UTC(ey,em-1,ed)-Date.UTC(sy,sm-1,sd))/86400000);
}
function explainData(key,rowIndex){
 const total=rowIndex==="total";
 const row=total?null:lastResult.rows[Number(rowIndex)];
 const p=lastPayload;
 const C=row?row.nominal:null;
 const t=Number(p.discount_rate);
 const tc=Number(p.time_rate);
 const tp=Number(p.proportional_rate);
 const tv=Number(p.vat_rate);
 const n=row?row.days:null;
 const nb=row?row.bank_days:null;
 const N=row?row.duration:null;
 const fmt=v=>money(v);
 const dt=(s)=>{const [y,m,d]=s.split("-");return `${d}/${m}/${y}`;};

 if(total){
  const specs={
   total_nominal:{title:"Valeur nominale totale",formula:"Cₜ = C₁ + C₂ + … + Cₘ",an:`Cₜ = ${rjoin(lastResult.rows.map(x=>fmt(x.nominal)))} = ${fmt(lastResult.total_nominal)} DT`,result:lastResult.total_nominal,note:"On additionne les valeurs nominales de tous les effets remis à l'escompte."},
   average_duration:{title:"Durée moyenne pondérée",formula:"N̄ = Σ(Cᵢ × Nᵢ) / ΣCᵢ",an:`N̄ = (${lastResult.rows.map(x=>`${fmt(x.nominal)} × ${x.duration}`).join(" + ")}) / ${fmt(lastResult.total_nominal)} = ${percent(lastResult.average_duration)} jours`,result:percent(lastResult.average_duration)+" jours",note:"La durée moyenne est pondérée par les valeurs nominales : un effet de montant plus élevé pèse davantage dans la moyenne."},
   total_discount:{title:"Total des escomptes",formula:"Eₜ = e₁ + e₂ + … + eₘ",an:`Eₜ = ${rjoin(lastResult.rows.map(x=>fmt(x.discount)))} = ${fmt(lastResult.total_discount)} DT`,result:lastResult.total_discount,note:"Le total correspond à la somme des escomptes calculés séparément pour chaque effet."},
   total_time:{title:"Total des commissions liées au temps",formula:"Cₜₑₘₚₛ = Σ [Cᵢ × tₜ × Nᵢ / 36 000]",an:`Cₜₑₘₚₛ = ${rjoin(lastResult.rows.map(x=>fmt(x.time_commission)))} = ${fmt(lastResult.total_time)} DT`,result:lastResult.total_time,note:`Le taux de commission liée au temps saisi est de ${percent(tc)} %.`},
   total_proportional:{title:"Total des commissions proportionnelles",formula:"Cₚ = Σ [Cᵢ × tₚ / 100]",an:`Cₚ = ${rjoin(lastResult.rows.map(x=>fmt(x.proportional_commission)))} = ${fmt(lastResult.total_proportional)} DT`,result:lastResult.total_proportional,note:`Le taux de commission proportionnelle saisi est de ${percent(tp)} %.`},
   total_fixed:{title:"Total des commissions fixes",formula:"C𝒻 = F₁ + F₂ + … + Fₘ",an:`C𝒻 = ${rjoin(lastResult.rows.map(x=>fmt(x.fixed_fee)))} = ${fmt(lastResult.total_fixed)} DT`,result:lastResult.total_fixed,note:"Les commissions fixes sont saisies effet par effet dans le tableau initial."},
   total_vat:{title:"TVA totale",formula:"TVAₜ = Σ(Fᵢ × taux TVA / 100)",an:`TVAₜ = ${rjoin(lastResult.rows.map(x=>fmt(x.vat)))} = ${fmt(lastResult.vat)} DT`,result:lastResult.vat,note:`Dans cette simulation, la TVA est calculée sur les commissions fixes uniquement, au taux indiqué de ${percent(tv)} %.`},
   total_agios:{title:"Total des agios",formula:"A = Eₜ + Cₜₑₘₚₛ + Cₚ + C𝒻 + TVAₜ",an:`A = ${fmt(lastResult.total_discount)} + ${fmt(lastResult.total_time)} + ${fmt(lastResult.total_proportional)} + ${fmt(lastResult.total_fixed)} + ${fmt(lastResult.vat)} = ${fmt(lastResult.agios)} DT`,result:lastResult.agios,note:"Les agios représentent toutes les retenues appliquées au bordereau : escompte, commissions et TVA."},
   total_net:{title:"Montant net total à recevoir",formula:"Vₙₑₜ = Cₜ − A",an:`Vₙₑₜ = ${fmt(lastResult.total_nominal)} − ${fmt(lastResult.agios)} = ${fmt(lastResult.net)} DT`,result:lastResult.net,note:"C'est le montant qui sera crédité après déduction des agios."}
  };
  return specs[key];
 }
 const label=`${row.reference} · ${row.debtor}`;
 const specs={
  nominal:{title:"Valeur nominale",formula:"C = valeur portée sur l'effet de commerce",an:`C = ${fmt(C)} DT (valeur saisie dans le formulaire)`,result:C,note:"La valeur nominale est inscrite sur l'effet. Elle constitue la base du calcul de l'escompte."},
  days:{title:"Nombre de jours jusqu'à l'échéance",formula:"n = Date d'échéance − Date de remise",an:`n = ${dt(p.discount_date)} → ${row.maturity} = ${n} jours`,result:`${n} jours`,note:"Le nombre de jours est calculé entre la date de remise à l'escompte et la date d'échéance de l'effet."},
  bank_days:{title:"Jours de banque",formula:"nB = jours de banque retenus pour l'effet",an:`nB = ${nb} jour(s)`,result:`${nb} jours`,note:"Les jours de banque sont ajoutés à la durée de l'escompte. La valeur utilisée est celle saisie sur la ligne, ou le paramètre par défaut si le champ est vide."},
  duration:{title:"Durée totale d'escompte",formula:"N = n + nB",an:`N = ${n} + ${nb} = ${N} jours`,result:`${N} jours`,note:"La durée retenue pour calculer l'escompte inclut les jours entre la remise et l'échéance ainsi que les jours de banque."},
  discount:{title:"Escompte commercial",formula:"e = C × t × (n + nB) / 36 000",an:`e = ${fmt(C)} × ${percent(t)} × (${n} + ${nb}) / 36 000\n e = ${fmt(C)} × ${percent(t)} × ${N} / 36 000 = ${fmt(row.discount)} DT`,result:row.discount,note:"Il s'agit de l'intérêt simple retenu par la banque avant l'échéance. La base annuelle commerciale utilisée dans le cours est de 360 jours."},
  time_commission:{title:"Commission liée au temps",formula:"Ctemps = C × tc × (n + nB) / 36 000",an:`Ctemps = ${fmt(C)} × ${percent(tc)} × (${n} + ${nb}) / 36 000\nCtemps = ${fmt(row.time_commission)} DT`,result:row.time_commission,note:"Cette commission varie selon la valeur nominale et la durée. Le taux correspondant est paramétrable dans la zone des paramètres."},
  proportional_commission:{title:"Commission proportionnelle",formula:"Cp = C × tp / 100",an:`Cp = ${fmt(C)} × ${percent(tp)} / 100 = ${fmt(row.proportional_commission)} DT`,result:row.proportional_commission,note:"Cette commission est calculée en fonction de la valeur nominale de l'effet, au taux proportionnel saisi."},
  fixed_fee:{title:"Commission fixe",formula:"Cf = montant fixe saisi pour l'effet",an:`Cf = ${fmt(row.fixed_fee)} DT (valeur saisie dans la ligne de l'effet)`,result:row.fixed_fee,note:"Il s'agit d'un montant fixe renseigné manuellement dans le bordereau, et non d'un intérêt calculé sur une durée."},
  vat:{title:"TVA sur commission fixe",formula:"TVA = Cf × taux TVA / 100",an:`TVA = ${fmt(row.fixed_fee)} × ${percent(tv)} / 100 = ${fmt(row.vat)} DT`,result:row.vat,note:"Hypothèse de cette interface : la TVA est appliquée à la commission fixe de service, conformément au paramétrage affiché. Si l'énoncé précise une autre assiette de TVA, cette règle est à adapter."},
  agios:{title:"Agios de l'effet",formula:"A = e + Ctemps + Cp + Cf + TVA",an:`A = ${fmt(row.discount)} + ${fmt(row.time_commission)} + ${fmt(row.proportional_commission)} + ${fmt(row.fixed_fee)} + ${fmt(row.vat)} = ${fmt(row.agios)} DT`,result:row.agios,note:"Les agios sont la retenue totale effectuée par la banque sur cet effet."},
  net:{title:"Valeur nette de l'effet",formula:"Vnet = C − A",an:`Vnet = ${fmt(C)} − ${fmt(row.agios)} = ${fmt(row.net)} DT`,result:row.net,note:"La valeur nette est le montant correspondant à l'effet après déduction des agios."}
 };
 return {...specs[key],context:label};
}
function rjoin(values){return values.join(" + ");}
function openExplanation(key,rowIndex){
 if(!lastResult||!lastPayload)return;
 const d=explainData(key,rowIndex);
 if(!d)return;
 const row=rowIndex==="total"?null:lastResult.rows[Number(rowIndex)];
 const ctx=d.context||(row?`${row.reference} · ${row.debtor}`:"Synthèse du bordereau");
 $("explainTitle").textContent=d.title;
 $("explainBody").innerHTML=`
  <div class="explain-context"><i></i>${escapeHtml(ctx)}</div>
  <div class="explain-block"><div class="explain-label">FORMULE UTILISÉE</div><div class="explain-formula">${escapeHtml(d.formula)}</div></div>
  <div class="explain-block"><div class="explain-label">APPLICATION NUMÉRIQUE (A.N.)</div><div class="explain-an">${escapeHtml(d.an)}</div></div>
  <div class="explain-result"><span>RÉSULTAT OBTENU</span><strong>${typeof d.result==="number"?money(d.result)+" DT":escapeHtml(String(d.result))}</strong></div>
  <p class="explain-note">${escapeHtml(d.note)}</p>`;
 $("explainOverlay").classList.remove("hidden");
 $("closeExplain").focus();
}
function closeExplanation(){$("explainOverlay").classList.add("hidden");}
$("resultTableWrap").addEventListener("click",event=>{
 const button=event.target.closest("[data-detail]");
 if(button)openExplanation(button.dataset.detail,button.dataset.row);
});
$("closeExplain").addEventListener("click",closeExplanation);
$("doneExplain").addEventListener("click",closeExplanation);
$("explainOverlay").addEventListener("click",event=>{if(event.target===$("explainOverlay"))closeExplanation();});
document.addEventListener("keydown",event=>{if(event.key==="Escape")closeExplanation();});

async function bootPython(){
 try{
  if(typeof loadPyodide!=="function")throw new Error("Bibliothèque Python indisponible");
  pyodide=await loadPyodide({indexURL:"https://cdn.jsdelivr.net/pyodide/v0.29.3/full/"});
  const pythonResponse = await fetch("main.py");
  if (!pythonResponse.ok) throw new Error("Impossible de charger main.py");
  const pythonCode = await pythonResponse.text();
  await pyodide.runPythonAsync(pythonCode);
  $("engineState").classList.add("ready");$("engineStatus").textContent="Moteur Python opérationnel";
  $("calculateBtn").disabled=false;$("calculateBtn").textContent="Calculer le bordereau　→";
  showToast("Le moteur Python est prêt.");
 }catch(e){
  $("engineStatus").textContent="Moteur Python indisponible";
  $("calculateBtn").disabled=true;
  showError("Impossible de charger le moteur Python. Vérifiez votre connexion Internet puis actualisez la page.");
 }
}
async function calculate(){
 clearError();
 if(!pyodide){showError("Le moteur Python n'est pas encore prêt.");return;}
 const payload=collectPayload();
 if(!payload.discount_date){showError("Veuillez choisir la date de remise à l'escompte.");return;}
 if(!payload.effects.length){showError("Ajoutez au moins un effet au bordereau.");return;}
 for(let i=0;i<payload.effects.length;i++){
  const e=payload.effects[i];
  if(!e.maturity||!e.nominal){showError(`Effet ${i+1} : renseignez la date d'échéance et la valeur nominale.`);return;}
 }
 const btn=$("calculateBtn");btn.disabled=true;btn.textContent="Calcul en cours…";
 try{
  pyodide.globals.set("payload_json",JSON.stringify(payload));
  const raw=await pyodide.runPythonAsync("calculate(payload_json)");
  lastResult=JSON.parse(raw);lastPayload=payload;renderResults(lastResult);showToast("Bordereau calculé avec succès.");
 }catch(e){showError(e.message||"Une erreur est survenue lors du calcul.");}
 finally{btn.disabled=false;btn.textContent="Calculer le bordereau　→";}
}
function loadDemo(){
 // Exemple du cours (CH02, bordereau d'escompte) : net attendu 4 432,790 DT, agios 67,210 DT
 $("effectsBody").innerHTML="";
 $("discountDate").value="2026-04-25";
 $("discountRate").value="9.5";$("bankDays").value="1";$("timeRate").value="0.5";
 $("proportionalRate").value="0";$("vatRate").value="18";
 addEffect({reference:"Effet 1",debtor:"Tunis · BIAT",maturity:"2026-05-14",nominal:810,bank_days:"",fixed_fee:1});
 addEffect({reference:"Effet 2",debtor:"Gabès · STB",maturity:"2026-06-23",nominal:954,bank_days:"",fixed_fee:1.2});
 addEffect({reference:"Effet 3",debtor:"Gabès · BIAT",maturity:"2026-05-19",nominal:936,bank_days:"",fixed_fee:0.5});
 addEffect({reference:"Effet 4",debtor:"Sfax · BNA",maturity:"2026-07-03",nominal:1800,bank_days:"",fixed_fee:1.8});
 clearError();showToast("Exemple du cours chargé : net attendu 4 432,790 DT.");
 calculate();
}
function clearEffects(){
 $("effectsBody").innerHTML="";addEffect({});lastResult=null;lastPayload=null;closeExplanation();
 $("netValue").innerHTML='— <small>DT</small>';$("netStatus").textContent="En attente de calcul";
 $("kpiNominal").innerHTML='— <small>DT</small>';$("kpiAgios").innerHTML='— <small>DT</small>';$("kpiRate").innerHTML='— <small>%</small>';
 $("sumDiscount").textContent="— DT";$("sumTime").textContent="— DT";$("sumProp").textContent="— DT";$("sumFixed").textContent="— DT";$("sumVat").textContent="— DT";$("sumAgios").textContent="— DT";$("sumNominal").textContent="— DT";$("sumEffects").textContent="—";$("avgDuration").textContent="— jours";$("realRate").textContent="—";$("realRateHT").textContent="—";$("realRateHTDays").textContent="—";$("agioShare").textContent="—";
 ["barDiscount","barTime","barProp","barFixed","barVat"].forEach(id=>$(id).style.width="0");
 $("resultTableWrap").innerHTML='<div class="empty-result">Les résultats détaillés apparaîtront ici après le calcul du bordereau.</div>';
 $("exportCsv").disabled=true;$("printBtn").disabled=true;clearError();
}
function exportCsv(){
 if(!lastResult)return;
 const head=["N°","Référence","Client","Échéance","Valeur nominale (DT)","Jours jusqu'à échéance","Jours de banque","Durée totale","Escompte","Commission liée au temps","Commission proportionnelle","Commission fixe","TVA","Agios","Net effet"];
 const rows=lastResult.rows.map(r=>[r.number,r.reference,r.debtor,r.maturity,r.nominal,r.days,r.bank_days,r.duration,r.discount,r.time_commission,r.proportional_commission,r.fixed_fee,r.vat,r.agios,r.net]);
 rows.push(["","","","TOTAL",lastResult.total_nominal,"","","",lastResult.total_discount,lastResult.total_time,lastResult.total_proportional,lastResult.total_fixed,lastResult.vat,lastResult.agios,lastResult.net]);
 const csv="\uFEFF"+[head,...rows].map(row=>row.map(x=>`"${String(x??"").replaceAll('"','""')}"`).join(";")).join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="bordereau_escompte.csv";a.click();URL.revokeObjectURL(url);
}
$("addEffect").addEventListener("click",()=>addEffect());
$("calculateBtn").addEventListener("click",calculate);
$("loadExample").addEventListener("click",loadDemo);
$("clearEffects").addEventListener("click",clearEffects);
$("exportCsv").addEventListener("click",exportCsv);
$("printBtn").addEventListener("click",()=>window.print());
["discountDate","discountRate","bankDays","timeRate","proportionalRate","vatRate"].forEach(id=>$(id).addEventListener("input",invalidateResults));
function setSidebarOpen(open){
 document.body.classList.toggle("sidebar-open",open);
 document.body.classList.toggle("sidebar-closed",!open);
 const toggle=$("sidebarToggle");
 toggle.setAttribute("aria-expanded",String(open));
 toggle.setAttribute("aria-label",open?"Fermer le menu latéral":"Ouvrir le menu latéral");
 toggle.title=open?"Fermer le menu":"Ouvrir le menu";
 toggle.textContent=open?"×":"☰";
}
$("sidebarToggle").addEventListener("click",()=>{
 setSidebarOpen(!document.body.classList.contains("sidebar-open"));
});
$("sidebarBackdrop").addEventListener("click",()=>setSidebarOpen(false));
document.querySelectorAll(".nav-link").forEach(link=>{
 link.addEventListener("click",()=>setSidebarOpen(false));
});
document.addEventListener("keydown",event=>{
 if(event.key==="Escape" && document.body.classList.contains("sidebar-open"))setSidebarOpen(false);
});

$("discountDate").value=localISO(new Date());
addEffect({});
bootPython();

