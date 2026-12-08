// Extension: selfie + GPS + client sites + offline sync, leave balances, payroll.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
module.exports=function(app,db,auth,today,dist,OFF){
db.exec(`create table if not exists sites(id integer primary key,name text,lat real,lng real,radius real default 200);
create table if not exists payroll(user_id int,month text,data text,net real,status text default 'Draft',bonus real default 0,other real default 0,primary key(user_id,month));`);
for(const c of ['photo text','acc real','note text','offline int default 0','site text'])try{db.exec('alter table punches add column '+c)}catch(e){}
const PD=path.join(__dirname,'photos');fs.mkdirSync(PD,{recursive:true});
const TZ=process.env.TZ_NAME||'Asia/Kolkata',r2=x=>Math.round(x*100)/100;
const ENT={Casual:+process.env.LV_CASUAL||12,Sick:+process.env.LV_SICK||8,Earned:+process.env.LV_EARNED||15};
const D=s=>new Date(s+'T00:00:00Z');
const span=(a,b)=>{const o=[];for(let d=D(a);d<=D(b);d=new Date(d.getTime()+864e5))o.push(d.toISOString().slice(0,10));return o};
const ldays=(a,b)=>span(a,b).filter(x=>D(x).getUTCDay()!==0).length; // Sunday = weekly off
// ---------- Leave balances ----------
function balance(uid,year){const out={};for(const t in ENT)out[t]={total:ENT[t],used:0,pending:0};
 for(const l of db.prepare("select * from leaves where user_id=? and status!='Rejected' and substr(from_d,1,4)=?").all(uid,String(year)))
  if(out[l.type])out[l.type][l.status==='Approved'?'used':'pending']+=ldays(l.from_d,l.to_d);return out}
app.post('/api/leaves',auth(),(req,res)=>{const {type='Casual',from,to,reason}=req.body;
 if(!from||!to||to<from||from.slice(0,4)!==to.slice(0,4))return res.status(400).json({error:'Invalid dates (cannot span two years)'});
 const n=ldays(from,to);if(!n)return res.status(400).json({error:'Only Sundays selected'});
 if(type!=='Unpaid'){const b=balance(req.user.id,from.slice(0,4))[type];if(!b)return res.status(400).json({error:'Unknown leave type'});
  if(b.used+b.pending+n>b.total)return res.status(400).json({error:`Insufficient ${type} balance (${b.total-b.used-b.pending} left)`})}
 db.prepare('insert into leaves(user_id,type,from_d,to_d,reason) values(?,?,?,?,?)').run(req.user.id,type,from,to,String(reason||'').slice(0,300));res.json({ok:true})});
app.get('/api/leave-balance',auth(),(req,res)=>res.json(balance(req.user.role==='admin'&&req.query.user?+req.query.user:req.user.id,req.query.year||today().slice(0,4))));
// ---------- Field attendance: selfie + GPS + sites + offline ----------
app.post('/api/punch',auth(),(req,res)=>{const {type,lat,lng,acc,selfie,note,clientTs}=req.body;
 if(!['in','out'].includes(type)||typeof lat!=='number'||typeof lng!=='number')return res.status(400).json({error:'Location and type required'});
 if(typeof selfie!=='string'||selfie.length>400000||!/^data:image\/jpeg;base64,/.test(selfie))return res.status(400).json({error:'Selfie required'});
 let ts=new Date(),off=0;if(clientTs){const c=new Date(clientTs);if(c<ts&&ts-c<864e5){ts=c;off=1}}
 const date=ts.toLocaleDateString('en-CA',{timeZone:TZ});
 const last=db.prepare('select type from punches where user_id=? and date=? order by ts desc limit 1').get(req.user.id,date);
 if((last?last.type:'out')===type)return res.status(400).json({error:'Already punched '+type});
 let mode='field',site=null;
 if(OFF.lat&&dist(lat,lng,OFF.lat,OFF.lng)<=OFF.r)mode='office';
 else for(const s of db.prepare('select * from sites').all())if(dist(lat,lng,s.lat,s.lng)<=s.radius){mode='site';site=s.name;break}
 const fn=`${Date.now()}-${req.user.id}-${crypto.randomBytes(3).toString('hex')}.jpg`;
 fs.writeFileSync(path.join(PD,fn),Buffer.from(selfie.split(',')[1],'base64'));
 db.prepare('insert into punches(user_id,type,ts,date,lat,lng,mode,photo,acc,note,offline,site) values(?,?,?,?,?,?,?,?,?,?,?,?)').run(req.user.id,type,ts.toISOString(),date,lat,lng,mode,fn,+acc||null,String(note||'').slice(0,200),off,site);
 res.json({ok:true,mode,site})});
app.get('/api/punches2',auth('admin'),(req,res)=>res.json(db.prepare('select p.id,p.type,p.ts,p.mode,p.site,p.lat,p.lng,p.acc,p.note,p.offline,u.name from punches p join users u on u.id=p.user_id where p.date=? order by p.ts desc').all(req.query.date||today())));
app.get('/api/photo/:id',auth('admin'),(req,res)=>{const p=db.prepare('select photo from punches where id=?').get(req.params.id);
 if(!p||!p.photo)return res.sendStatus(404);res.sendFile(path.join(PD,path.basename(p.photo)))});
app.get('/api/sites',auth('admin'),(req,res)=>res.json(db.prepare('select * from sites').all()));
app.post('/api/sites',auth('admin'),(req,res)=>{const {name,lat,lng,radius}=req.body;if(!name||isNaN(lat)||isNaN(lng))return res.status(400).json({error:'Name, lat, lng required'});
 db.prepare('insert into sites(name,lat,lng,radius) values(?,?,?,?)').run(name,+lat,+lng,+radius||200);res.json({ok:true})});
app.delete('/api/sites/:id',auth('admin'),(req,res)=>{db.prepare('delete from sites where id=?').run(req.params.id);res.json({ok:true})});
app.put('/api/employees/:id/ctc',auth('admin'),(req,res)=>{db.prepare('update users set ctc=? where id=?').run(+req.body.ctc||0,req.params.id);res.json({ok:true})});
// ---------- Payroll ----------
function calc(u,month,bonus,other){const [y,m]=month.split('-').map(Number),dim=new Date(y,m,0).getDate();
 const first=month+'-01',last=month+'-'+String(dim).padStart(2,'0'),t=today();
 const present=new Set(db.prepare("select distinct date from punches where user_id=? and type='in' and substr(date,1,7)=?").all(u.id,month).map(r=>r.date));
 const lv={};for(const l of db.prepare("select * from leaves where user_id=? and status='Approved' and from_d<=? and to_d>=?").all(u.id,last,first))for(const d of span(l.from_d,l.to_d))lv[d]=l.type;
 let lop=0;for(const d of span(first,last)){if(D(d).getUTCDay()===0||d>t||present.has(d))continue;if(lv[d]&&lv[d]!=='Unpaid')continue;lop++}
 const f=(dim-lop)/dim,basic=u.ctc*.5*f,hra=u.ctc*.2*f,spl=u.ctc*.3*f,gross=basic+hra+spl;
 const pf=Math.min(basic,15000)*.12,esi=gross<=21000?gross*.0075:0,pt=gross>0?(+process.env.PT||200):0;
 const net=gross-pf-esi-pt+bonus-other;
 return Object.fromEntries(Object.entries({days:dim,lop,basic,hra,spl,gross,pf,esi,pt,bonus,other,net}).map(([k,v])=>[k,r2(v)]))}
const up=db.prepare('insert into payroll(user_id,month,data,net,bonus,other) values(?,?,?,?,?,?) on conflict(user_id,month) do update set data=excluded.data,net=excluded.net,bonus=excluded.bonus,other=excluded.other');
const okM=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m||'');
app.post('/api/payroll/run',auth('admin'),(req,res)=>{const m=req.body.month;if(!okM(m))return res.status(400).json({error:'Bad month'});
 for(const u of db.prepare("select * from users where active=1 and ctc>0").all()){
  const ex=db.prepare('select * from payroll where user_id=? and month=?').get(u.id,m);if(ex&&ex.status==='Final')continue;
  const d=calc(u,m,ex?ex.bonus:0,ex?ex.other:0);up.run(u.id,m,JSON.stringify(d),d.net,d.bonus,d.other)}
 res.json({ok:true})});
app.post('/api/payroll/adjust',auth('admin'),(req,res)=>{const {user_id,month,bonus,other}=req.body,u=db.prepare('select * from users where id=?').get(user_id);
 const ex=db.prepare('select status from payroll where user_id=? and month=?').get(user_id,month);
 if(!u||!okM(month)||(ex&&ex.status==='Final'))return res.status(400).json({error:'Cannot adjust'});
 const d=calc(u,month,+bonus||0,+other||0);up.run(u.id,month,JSON.stringify(d),d.net,d.bonus,d.other);res.json({ok:true})});
app.post('/api/payroll/finalize',auth('admin'),(req,res)=>{db.prepare("update payroll set status='Final' where month=?").run(req.body.month);res.json({ok:true})});
app.get('/api/payroll',auth('admin'),(req,res)=>res.json(db.prepare('select p.*,u.name from payroll p join users u on u.id=p.user_id where p.month=?').all(req.query.month).map(r=>({...r,data:JSON.parse(r.data)}))));
app.get('/api/payslip',auth(),(req,res)=>{const r=db.prepare("select p.*,u.name from payroll p join users u on u.id=p.user_id where p.user_id=? and p.month=? and p.status='Final'").get(req.user.id,req.query.month);
 if(!r)return res.status(404).json({error:'Payslip not published for this month'});res.json({name:r.name,month:r.month,data:JSON.parse(r.data)})});
};
