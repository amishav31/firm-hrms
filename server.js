const express=require('express'),Database=require('better-sqlite3'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),crypto=require('crypto'),path=require('path');
const db=new Database(process.env.DB||'hrms.db');
const SECRET=process.env.JWT_SECRET||crypto.randomBytes(32).toString('hex');
const TZ=process.env.TZ_NAME||'Asia/Kolkata';
db.exec(`create table if not exists users(id integer primary key,name text,email text unique,hash text,role text default 'employee',dept text,ctc real default 0,active int default 1);
create table if not exists punches(id integer primary key,user_id int,type text,ts text,date text,lat real,lng real,mode text);
create table if not exists leaves(id integer primary key,user_id int,type text,from_d text,to_d text,reason text,status text default 'Pending');`);
if(!db.prepare('select 1 from users').get()){const pw=crypto.randomBytes(5).toString('hex');
 db.prepare('insert into users(name,email,hash,role) values(?,?,?,?)').run('Admin','admin@firm.com',bcrypt.hashSync(pw,10),'admin');
 console.log('FIRST RUN ADMIN LOGIN: admin@firm.com /',pw)}
const OFF={lat:+process.env.OFFICE_LAT||0,lng:+process.env.OFFICE_LNG||0,r:+process.env.OFFICE_RADIUS||200};
const rad=x=>x*Math.PI/180;
function dist(a,b,c,d){const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;return 2*6371e3*Math.asin(Math.sqrt(h))}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:TZ});
const app=express();app.use(express.json({limit:'1mb'}));app.use(express.static(path.join(__dirname,'public')));
const auth=role=>(req,res,next)=>{try{const u=jwt.verify((req.headers.authorization||'').slice(7),SECRET);
 if(role&&u.role!==role)return res.status(403).json({error:'Forbidden'});req.user=u;next()}catch(e){res.status(401).json({error:'Login required'})}};
app.post('/api/login',(req,res)=>{const u=db.prepare('select * from users where email=? and active=1').get(String(req.body.email||'').trim().toLowerCase());
 if(!u||!bcrypt.compareSync(String(req.body.password||''),u.hash))return res.status(401).json({error:'Invalid credentials'});
 res.json({token:jwt.sign({id:u.id,role:u.role,name:u.name},SECRET,{expiresIn:'12h'}),name:u.name,role:u.role})});
// Attendance: employees punch from anywhere; GPS is stored, office/field mode is derived
app.get('/api/punches/mine',auth(),(req,res)=>res.json(db.prepare('select type,ts,mode from punches where user_id=? order by id desc limit 30').all(req.user.id)));
app.get('/api/punches',auth('admin'),(req,res)=>res.json(db.prepare('select p.type,p.ts,p.mode,p.lat,p.lng,u.name from punches p join users u on u.id=p.user_id where p.date=? order by p.id desc').all(req.query.date||today())));
app.get('/api/report',auth('admin'),(req,res)=>{const m=String(req.query.month||today().slice(0,7));
 res.json(db.prepare(`select u.name,u.dept,count(distinct p.date) days_present,sum(p.mode='field' and p.type='in') field_days from users u left join punches p on p.user_id=u.id and p.type='in' and substr(p.date,1,7)=? where u.active=1 and u.role='employee' group by u.id`).all(m))});
// Employees
app.get('/api/employees',auth('admin'),(req,res)=>res.json(db.prepare('select id,name,email,role,dept,ctc,active from users').all()));
app.post('/api/employees',auth('admin'),(req,res)=>{const {name,email,password,dept,ctc,role}=req.body;
 if(!name||!email||!password||password.length<8)return res.status(400).json({error:'Name, email and 8+ char password required'});
 try{db.prepare('insert into users(name,email,hash,role,dept,ctc) values(?,?,?,?,?,?)').run(name,email.toLowerCase(),bcrypt.hashSync(password,10),role==='admin'?'admin':'employee',dept||'',+ctc||0);res.json({ok:true})}
 catch(e){res.status(400).json({error:'Email already exists'})}});
app.delete('/api/employees/:id',auth('admin'),(req,res)=>{db.prepare('update users set active=0 where id=? and id!=?').run(req.params.id,req.user.id);res.json({ok:true})});
// Leaves
app.get('/api/leaves',auth(),(req,res)=>res.json(db.prepare(`select l.*,u.name from leaves l join users u on u.id=l.user_id ${req.user.role==='admin'?'':'where l.user_id='+(+req.user.id)} order by l.id desc`).all()));
app.put('/api/leaves/:id',auth('admin'),(req,res)=>{if(!['Approved','Rejected'].includes(req.body.status))return res.sendStatus(400);
 db.prepare('update leaves set status=? where id=?').run(req.body.status,req.params.id);res.json({ok:true})});
require('./extra')(app,db,auth,today,dist,OFF);
app.listen(process.env.PORT||3000,()=>console.log('HRMS running on port',process.env.PORT||3000));
