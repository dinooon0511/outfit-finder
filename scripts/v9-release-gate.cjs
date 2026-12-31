'use strict';
// No automatic deployment. Reviewer independence must be confirmed by release owner.
const fs=require('node:fs'),path=require('node:path');
function evaluate(report,keys,reviews=[],evidence={}){
 const map=new Map(keys.map(k=>[k.id,k])),votes=new Map(),conflicts=new Set(),reviewers=new Set();
 for(const r of reviews){if(typeof r.reviewer!=='string'||!r.reviewer.trim()||!Array.isArray(r.votes))continue;reviewers.add(r.reviewer);for(const v of r.votes){const k=map.get(v.id);if(!k||k.identical||!['A','B','tie','missing'].includes(v.choice))continue;const key=r.reviewer+'\0'+v.id;if(votes.has(key)&&votes.get(key)!==v.choice){conflicts.add(key);votes.delete(key)}else if(!conflicts.has(key))votes.set(key,v.choice)}}
 const signatures=new Map();for(const k of keys){if(k.identical||signatures.has(k.signature))continue;signatures.set(k.signature,k)}
 let wins=0,losses=0,ties=0,reviewed=0;const byKind={outfit:{wins:0,losses:0,ties:0},capsule:{wins:0,losses:0,ties:0}};const kinds=new Map((report.reviewPairs||[]).map(p=>[p.id,p.kind]));
 for(const k of signatures.values()){const q=[...reviewers].map(r=>votes.get(r+'\0'+k.id)).filter(v=>v&&v!=='missing');if(q.length<3)continue;reviewed++;const w=q.filter(v=>v===k.visual).length,l=q.filter(v=>v!==k.visual&&v!=='tie').length;const kind=byKind[kinds.get(k.id)];if(w>q.length/2){wins++;if(kind)kind.wins++}else if(l>q.length/2){losses++;if(kind)kind.losses++}else{ties++;if(kind)kind.ties++}}
 const os=report.results.filter(r=>r.kind==='outfits'),cs=report.results.filter(r=>r.kind==='capsule');
 const constraints=report.offParity===true&&os.length>=30&&cs.length>=30&&os.every(r=>r.baseline.overBudget===0&&r.visual.overBudget===0&&r.visual.duplicate===0&&r.visual.lockViolation===0&&r.visual.complete>=r.baseline.complete&&r.visual.distinct>=r.baseline.distinct&&r.visual.uniqueItems>=r.baseline.uniqueItems)&&cs.every(r=>!r.baseline.complete||r.visual.complete&&r.visual.distinct>=r.baseline.distinct&&r.visual.reach+1e-8>=r.baseline.reach&&r.visual.minUsage>=r.baseline.minUsage&&r.visual.combinations>=r.baseline.combinations&&r.visual.validLooks===true);
 const human=reviewed>=150&&wins+losses>=60&&wins/(wins+losses)>=.65&&reviewers.size>=3&&evidence.independenceVerified===true&&byKind.outfit.wins+byKind.outfit.losses>=40&&byKind.outfit.wins/(byKind.outfit.wins+byKind.outfit.losses)>=.65&&byKind.capsule.wins+byKind.capsule.losses>=10&&byKind.capsule.wins/(byKind.capsule.wins+byKind.capsule.losses)>=.65;
 const device=evidence.mobileVerified===true&&Number.isFinite(evidence.mobileP95Overhead)&&evidence.mobileP95Overhead<=.05;
 const attributes=evidence.enabledVisualAttributesValidated===true; // none of the experimental width/shape/etc heads are enabled
 const coverage=evidence.fullCatalogCoverage>=.99&&evidence.samePhotoContentVerified===true;
 const checks={constraints,human,device,attributes,coverage};
 return {checks,reviewed,wins,losses,ties,byKind,reviewers:reviewers.size,releaseAllowed:Object.values(checks).every(Boolean),requiresOwnerApproval:true};
}
if(require.main===module){const dir=process.argv[2]||'v9-output',report=JSON.parse(fs.readFileSync(path.join(dir,'report.json'))),keys=JSON.parse(fs.readFileSync(path.join(dir,'blind-key.json')));const reviewDir=process.argv[3],evidencePath=process.argv[4],reviews=reviewDir?fs.readdirSync(reviewDir).filter(x=>x.endsWith('.json')).map(x=>JSON.parse(fs.readFileSync(path.join(reviewDir,x)))):[],evidence=evidencePath?JSON.parse(fs.readFileSync(evidencePath)):{};const gate=evaluate(report,keys,reviews,evidence);fs.writeFileSync(path.join(dir,'release-gate.json'),JSON.stringify(gate,null,2));console.log('V9_GATE',JSON.stringify(gate))}
module.exports={evaluate};
