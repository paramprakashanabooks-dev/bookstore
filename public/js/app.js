let lang=localStorage.lang==='"kn"'?'kn':'en',user=null,books=[],cfg={whatsapp:'',gpay:'',upi:''},googleId='',token=localStorage.token||'';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const save=(k,v)=>localStorage[k]=JSON.stringify(v);
async function api(path,method='GET',body){const res=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:body&&JSON.stringify(body)});
 const data=await res.json().catch(()=>({}));if(res.status===401&&user&&path!=='login')logout();if(!res.ok)throw new Error(data.error||'Request failed');return data}
function signedIn(d){token=localStorage.token=d.token;user=d.user;save('me',user);start()}
const isAdmin=()=>user?.role==='admin';
async function load(){books=await api('books');cfg=await api('settings')}
function nav(){$('#nav').hidden=!user;$('#nav').innerHTML=(user?`<button onclick="home()">Books</button><button onclick="orders()">${isAdmin()?'All orders':'My orders'}</button>${isAdmin()?'<button onclick="admin()">Admin</button>':''}<button onclick="logout()">Log out</button>`:'')}
function show(h){nav();$('#app').innerHTML=h;scrollTo(0,0)}
function home(){if(!user)return login();show(`<h2>Books</h2><div class="grid">${books.map(b=>`<div class="book"><img src="${esc(b.img)}" alt="${esc(b.title)}"><h3>${esc(b.title)}</h3><p>${esc(b.desc)}</p><div class="price">₹${esc(b.price)}</div>${b.stock==='out'?'<b>Out of stock</b>':`<button onclick="buy('${esc(b.id)}')">Order book</button>`}</div>`).join('')||'<p>No books yet. The admin can add them after logging in.</p>'}</div>`)}
function login(role='user'){const ad=role==='admin',t=TEXT[lang];
 show(`<form class="box" id="f"><div class="lang"><select id="lang" aria-label="Language / ಭಾಷೆ"><option value="en">English</option><option value="kn" ${lang==='kn'?'selected':''}>ಕನ್ನಡ</option></select></div>
 <div class="tabs"><button type="button" class="${ad?'off':''}" onclick="login('user')">${t.user}</button><button type="button" class="${ad?'':'off'}" onclick="login('admin')">${t.admin}</button></div>
 <h2>${ad?t.admin:t.user}</h2><label>${t.email}<input name="e" type="email" required></label><label>${t.password}<input name="p" type="password" minlength="6" required></label><button name="in">${t.login}</button> ${ad?'':`<button class="alt" name="up">${t.signup}</button>`}</form>`);
 $('#lang').onchange=ev=>{lang=ev.target.value;save('lang',lang);login(role)};
 $('#f').onsubmit=async ev=>{ev.preventDefault();const f=ev.target,e=f.e.value.toLowerCase().trim(),p=f.p.value;
  try{signedIn(await api('login','POST',{role,email:e,password:p,signup:ev.submitter?.name==='up'}))}catch(x){alert(x.message)}};
 if(!ad&&googleId&&window.google){$('#f').insertAdjacentHTML('beforeend','<div id="g"></div>');
  google.accounts.id.initialize({client_id:googleId,callback:async r=>{try{signedIn(await api('google','POST',{credential:r.credential}))}catch(x){alert(x.message)}}});
  google.accounts.id.renderButton($('#g'),{theme:'outline',size:'large',locale:lang})}}
const start=()=>isAdmin()?admin():home();
function logout(){user=null;token='';localStorage.removeItem('me');localStorage.removeItem('token');login()}
function buy(id){if(!user)return login();const b=books.find(x=>x.id===id);
 show(`<form class="box" id="f"><h2>Order: ${esc(b.title)}</h2>
 <label>Full name<input name="name" required></label><label>Phone number<input name="phone" type="tel" pattern="[0-9]{10}" title="10 digits" required></label>
 <label>Address<textarea name="address" rows="3" required></textarea></label><label>PIN code<input name="pin" pattern="[0-9]{6}" title="6 digits" required></label>
 <label>Copies<input name="qty" type="number" min="1" max="50" value="1" required></label>
 <div class="pay">Pay <b id="tot">₹${esc(b.price)}</b> by GPay to <b>${esc(cfg.gpay||'(number not set)')}</b><br>${cfg.upi?'<a class="btn" id="upi">Pay with UPI app</a>':''}</div>
 <label>UPI transaction ID (after paying)<input name="txn" required></label>
 <button>Place order</button></form>`);
 const f=$('#f'),upd=()=>{const t=b.price*f.qty.value;$('#tot').textContent='₹'+t;if(cfg.upi)$('#upi').href=`upi://pay?pa=${encodeURIComponent(cfg.upi)}&pn=Prakashana&am=${t}&cu=INR`};upd();f.qty.oninput=upd;
 f.onsubmit=async ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(f));
  let o;try{o=await api('orders','POST',{...d,bookId:b.id})}catch(x){return alert('Order not saved: '+x.message)}
  const msg=`New book order ${o.id}\nBook: ${o.book}\nCopies: ${o.qty}\nTotal: ₹${o.total}\nName: ${o.name}\nPhone: ${o.phone}\nAddress: ${o.address} - ${o.pin}\nUPI transaction ID: ${o.txn}\nI am attaching the payment screenshot.`;
  let n=cfg.whatsapp.replace(/\D/g,'');if(n.length===10)n='91'+n;
  show(`<div class="box"><h2>One more step</h2><p>Your order is saved. Open WhatsApp, press send, then attach your payment screenshot in the same chat.</p><a class="btn" target="_blank" href="https://wa.me/${n}?text=${encodeURIComponent(msg)}">Send order on WhatsApp</a></div>`)}}
async function orders(){const a=await api('orders');
 show(`<h2>Orders</h2>${a.map(o=>`<div class="row"><b>${esc(o.book)}</b> × ${esc(o.qty)}, ₹${esc(o.total)}
${esc(o.date)}
${esc(o.name)}, ${esc(o.phone)}
${esc(o.address)} - ${esc(o.pin)}
Transaction ID: ${esc(o.txn)}
${isAdmin()?`<select data-id="${esc(o.id)}">${['Payment to be checked','Paid','Shipped','Delivered','Cancelled'].map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select>`:'<b>'+esc(o.status)+'</b>'}</div>`).join('')||'<p>No orders yet.</p>'}`);
 document.querySelectorAll('select[data-id]').forEach(s=>s.onchange=()=>api('orders/'+s.dataset.id,'PATCH',{status:s.value}).catch(x=>alert(x.message)))}
const shrink=file=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>{const k=Math.min(1,700/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.8))};i.onerror=no;i.src=URL.createObjectURL(file)});
function admin(id){if(!isAdmin())return;const b=books.find(x=>x.id===id)||{};
 show(`<form class="box" id="f"><h2>${id?'Edit book':'Add book'}</h2><label>Book image<input name="file" type="file" accept="image/*" ${id?'':'required'}></label>
 <label>Title<input name="title" required value="${esc(b.title)}"></label><label>Price (₹)<input name="price" type="number" min="1" required value="${esc(b.price)}"></label>
 <label>Description<textarea name="desc" rows="4" required>${esc(b.desc)}</textarea></label><label>Availability<select name="stock"><option value="in">In stock</option><option value="out" ${b.stock==='out'?'selected':''}>Out of stock</option></select></label><button>Save book</button></form>
 <div class="box">${books.map(x=>`<div class="row">${esc(x.title)}, ₹${esc(x.price)} <button class="alt" onclick="admin('${esc(x.id)}')">Edit</button> <button onclick="remove('${esc(x.id)}')">Delete</button></div>`).join('')}</div>
 <form class="box" id="s"><h2>Payment and WhatsApp</h2><label>WhatsApp number for orders<input name="whatsapp" required value="${esc(cfg.whatsapp)}"></label><label>GPay number<input name="gpay" required value="${esc(cfg.gpay)}"></label><label>UPI ID (optional, adds a pay button)<input name="upi" value="${esc(cfg.upi)}"></label><button>Save settings</button></form>`);
 $('#f').onsubmit=async ev=>{ev.preventDefault();const f=ev.target;try{const d=Object.fromEntries(new FormData(f)),file=f.file.files[0];delete d.file;
   await api('books','POST',{...b,...d,price:+d.price,img:file?await shrink(file):b.img});await load();admin()}catch(x){alert('Could not save: '+(x.message||'use a JPG or PNG image'))}};
 $('#s').onsubmit=async ev=>{ev.preventDefault();try{await api('settings','POST',Object.fromEntries(new FormData(ev.target)));await load();alert('Settings saved')}catch(x){alert(x.message)}}}
async function remove(id){if(!confirm('Delete this book?'))return;try{await api('books/'+id,'DELETE');await load();admin()}catch(x){alert(x.message)}}
(async()=>{try{user=JSON.parse(localStorage.me||'null');if(!token)user=null;googleId=(await api('config')).googleClientId;await load();start()}
catch(x){$('#app').textContent='Could not load the shop: '+x.message}})();
