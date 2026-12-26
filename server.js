require('dotenv').config();
const express=require('express'),{MongoClient}=require('mongodb'),{OAuth2Client}=require('google-auth-library');
const jwt=require('jsonwebtoken'),bcrypt=require('bcryptjs'),{randomUUID}=require('crypto');
const {MONGODB_URI,JWT_SECRET,ADMIN_EMAIL,ADMIN_PASSWORD,GOOGLE_CLIENT_ID,PORT=3000}=process.env;
const missing=['MONGODB_URI','JWT_SECRET','ADMIN_EMAIL','ADMIN_PASSWORD'].filter(k=>!process.env[k]);
if(missing.length)throw new Error('Missing settings: '+missing.join(', '));
const app=express(),google=new OAuth2Client(GOOGLE_CLIENT_ID),adminEmail=ADMIN_EMAIL.toLowerCase();
app.use(express.json({limit:'2mb'}),express.static(__dirname+'/public'));
let db;
const str=(v,max=500)=>String(v??'').trim().slice(0,max);
const out=({_id,hash,...d})=>({id:_id,...d});
const fail=(code,msg)=>{throw Object.assign(new Error(msg),{code_:code})};
const route=fn=>async(req,res)=>{try{res.json(await fn(req)??{})}catch(e){if(!e.code_)console.error(e);res.status(e.code_||500).json({error:e.code_?e.message:'Server error'})}};
const me=req=>{try{return jwt.verify((req.headers.authorization||'').slice(7),JWT_SECRET)}catch{fail(401,'Please log in again')}};
const admin=req=>{if(me(req).role!=='admin')fail(403,'Admin only')};
const session=(email,role='user')=>{const user={email,role};return{user,token:jwt.sign(user,JWT_SECRET,{expiresIn:'7d'})}};

app.get('/api/config',route(()=>({googleClientId:GOOGLE_CLIENT_ID||''})));
app.post('/api/login',route(async({body})=>{
  const email=str(body.email).toLowerCase(),password=String(body.password||'');
  if(body.role==='admin'){if(email!==adminEmail||password!==ADMIN_PASSWORD)fail(401,'Wrong admin email or password');return session(email,'admin')}
  if(email===adminEmail)fail(400,'Admins must use the Admin login tab');
  const users=db.collection('users'),u=await users.findOne({_id:email});
  if(body.signup){if(u)fail(400,'Account already exists');if(password.length<6)fail(400,'Password needs 6 characters');await users.insertOne({_id:email,hash:await bcrypt.hash(password,10)})}
  else if(!u?.hash||!await bcrypt.compare(password,u.hash))fail(401,'Wrong email or password');
  return session(email)}));
app.post('/api/google',route(async({body})=>{
  let p;try{p=(await google.verifyIdToken({idToken:String(body.credential),audience:GOOGLE_CLIENT_ID})).getPayload()}catch{fail(401,'Google sign-in failed')}
  if(!p.email_verified)fail(401,'Google email is not verified');
  const email=p.email.toLowerCase();
  // Google proves who owns the email, so any earlier password on it is removed
  await db.collection('users').updateOne({_id:email},{$set:{name:p.name},$unset:{hash:''}},{upsert:true});
  return session(email)}));

app.get('/api/books',route(async()=>(await db.collection('books').find().toArray()).map(out)));
app.post('/api/books',route(async req=>{admin(req);const b=req.body,id=str(b.id)||randomUUID(),price=Number(b.price);
  if(!str(b.title)||!(price>0)||!String(b.img).startsWith('data:image/'))fail(400,'Title, price and image are needed');
  await db.collection('books').replaceOne({_id:id},{title:str(b.title,200),price,desc:str(b.desc,2000),stock:b.stock==='out'?'out':'in',img:b.img},{upsert:true})}));
app.delete('/api/books/:id',route(async req=>{admin(req);await db.collection('books').deleteOne({_id:req.params.id})}));
app.get('/api/settings',route(async()=>out(await db.collection('settings').findOne({_id:'main'})||{_id:'main',whatsapp:'',gpay:'',upi:''})));
app.post('/api/settings',route(async req=>{admin(req);const {whatsapp,gpay,upi}=req.body;
  await db.collection('settings').replaceOne({_id:'main'},{whatsapp:str(whatsapp),gpay:str(gpay),upi:str(upi)},{upsert:true})}));
app.get('/api/orders',route(async req=>{const u=me(req);return (await db.collection('orders').find(u.role==='admin'?{}:{email:u.email}).sort({created:-1}).toArray()).map(out)}));
app.post('/api/orders',route(async req=>{const u=me(req),d=req.body,qty=Number(d.qty),b=await db.collection('books').findOne({_id:str(d.bookId)});
  if(!b||b.stock==='out')fail(400,'This book is not available');
  if(!Number.isInteger(qty)||qty<1||qty>50)fail(400,'Copies must be 1 to 50');
  if(!str(d.name)||!/^\d{10}$/.test(d.phone)||!str(d.address)||!/^\d{6}$/.test(d.pin)||!str(d.txn))fail(400,'Please fill in all details correctly');
  const o={_id:randomUUID(),email:u.email,book:b.title,qty,total:b.price*qty,name:str(d.name),phone:str(d.phone),address:str(d.address),pin:str(d.pin),txn:str(d.txn),
    created:Date.now(),date:new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),status:'Payment to be checked'};
  await db.collection('orders').insertOne(o);return out(o)}));
app.patch('/api/orders/:id',route(async req=>{admin(req);await db.collection('orders').updateOne({_id:req.params.id},{$set:{status:str(req.body.status,40)}})}));

new MongoClient(MONGODB_URI).connect().then(c=>{db=c.db('bookstore');app.listen(PORT,()=>console.log('Open http://localhost:'+PORT))})
  .catch(e=>{console.error('MongoDB connection failed:',e.message);process.exit(1)});
