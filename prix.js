// Une fois par jour : relève les prix et écrit prix.json, que l'application télécharge.
// Règles de TCGCSV : une passe par jour, un nom de client, une pause entre les requêtes, jamais d'appel depuis l'application.
const fs=require('fs'),path=require('path'),D=__dirname,UA={'User-Agent':'NacrePrix/1.0'};
const J=f=>JSON.parse(fs.readFileSync(path.join(D,f),'utf8')),wait=t=>new Promise(r=>setTimeout(r,t));
async function get(u,texte){ for(let k=0;;k++) try{ const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(60000)}); if(r.status===403||r.status===429) throw Object.assign(Error('refus '+r.status+' '+u),{stop:1}); if(!r.ok) throw Error(r.status+' '+u); return await (texte?r.text():r.json()); }catch(e){ if(e.stop||k>2) throw e; await wait(3000); } }
// Même règle que la construction des données : Cardmarket s'il concorde avec TCGplayer, sinon TCGplayer.
function cote(usd,q,fx){ const c=x=>Math.round((x||0)*100),tc=Math.round((usd||0)*fx*100),c30=c(q?.avg30),c7=c(q?.avg7),ct=c(q?.trend),cl=c(q?.low),cv=c30||ct,a=Math.max(cv,tc),b=Math.min(cv,tc);
  const src=cv&&tc?(a/Math.max(1,b)<=3||a<300?1:2):tc?2:cv?1:0; return [src===1?cv:src===2?tc:0,src,tc,c30,c7,ct,cl]; }
async function main(){
  const maj=(await get('https://tcgcsv.com/last-updated.txt',1)).trim(),date=maj.slice(0,10),vieux=fs.existsSync(path.join(D,'prix.json'))?J('prix.json'):null;
  if(!process.argv.includes('--force')&&vieux?.maj===maj) return console.log('déjà à jour',date);
  const usd=+(await get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',1)).match(/USD' rate='([\d.]+)/)[1],fx=1/usd,cartes=J('cartes.json'),M=new Map();
  for(const cat of [3,68,71,85]) for(const g of (await get(`https://tcgcsv.com/tcgplayer/${cat}/groups`)).results){ await wait(120); for(const r of (await get(`https://tcgcsv.com/tcgplayer/${cat}/${g.groupId}/prices`)).results) if(r.marketPrice) M.set(r.productId+'|'+r.subTypeName,r.marketPrice); }
  const CM=new Map(); for(const n of [6,18,19]) for(const q of (await get(`https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_${n}.json`)).priceGuides) CM.set(q.idProduct,q);
  const c=[]; let n=0; for(const [id,sub,alt,cm] of cartes.c){ const p=cote(M.get(id+'|'+cartes.sub[sub]),cm&&CM.get(cm),fx); if(p[0]) n++; c.push(id,...p,alt<0?0:Math.round((M.get(id+'|'+cartes.sub[alt])||0)*fx*100)); }
  if(n<cartes.c.length*.7) throw Error('trop peu de prix ('+n+'), fichier précédent conservé');
  // Un point d'historique par mois, au premier passage à partir du 21.
  const mois=vieux?.mois||[],dernier=mois.at(-1)?.date||cartes.date; if(+date.slice(8)>=21&&date.slice(0,7)>dernier.slice(0,7)){ const v=[]; for(let i=0;i<c.length;i+=9) v.push(c[i+3]); mois.push({date,v}); }
  fs.writeFileSync(path.join(D,'prix.json'),JSON.stringify({maj,date,fx,c,mois:mois.slice(-12)})); console.log('prix du',date,n,'cartes cotées, taux',fx.toFixed(4));
}
if(require.main===module) main().catch(e=>{ console.error(e.message); process.exit(1); }); else module.exports={cote};
