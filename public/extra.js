var PT='in',Q=[];try{Q=JSON.parse(localStorage.q||'[]')}catch(e){}
function sq(){try{localStorage.q=JSON.stringify(Q)}catch(e){}}
function shrink(f){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){var i=new Image();i.onload=function(){var c=document.createElement('canvas'),k=320/Math.max(i.width,i.height,320);c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.6))};i.onerror=no;i.src=r.result};r.readAsDataURL(f)})}
function punch(t){PT=t;var f=$('#sf');f.value='';f.click()}
async function doPunch(){var f=$('#sf').files[0],s=$('#s'),p;if(!f)return;
 try{s.textContent='Getting location...';var c=await pos();p={type:PT,lat:c.latitude,lng:c.longitude,acc:c.accuracy,selfie:await shrink(f),note:$('#nt').value};
  var r=await api('punch',{method:'POST',body:p});s.textContent='Punched '+PT+' ('+r.mode+(r.site?': '+r.site:'')+')';hist()}
 catch(e){if(p&&e instanceof TypeError){p.clientTs=new Date().toISOString();Q.push(p);sq();s.textContent='No network: saved, will sync automatically ('+Q.length+' pending)'}else s.textContent=e}}
async function sync(){while(Q.length&&T){try{await api('punch',{method:'POST',body:Q[0]})}catch(e){if(e instanceof TypeError)return}Q.shift();sq()}}
addEventListener('online',sync);setInterval(sync,60000);
async function bal(){var b=await api('leave-balance');$('#bal').innerHTML=Object.keys(b).map(function(k){return'<span class="c" style="margin:0;padding:8px">'+k+': <b>'+(b[k].total-b[k].used-b[k].pending)+'</b> of '+b[k].total+' left</span>'}).join('')}
var ROWS=[['Basic','basic'],['HRA','hra'],['Special allowance','spl'],['Gross','gross'],['Provident fund','pf'],['ESI','esi'],['Professional tax','pt'],['Bonus','bonus'],['Other deductions','other'],['Net pay','net']];
function slip(d){var w=open('','_blank'),x=d.data;w.document.write('<title>Payslip</title><body style="font:14px sans-serif;max-width:560px;margin:20px auto"><h2>Payslip '+E(d.month)+'</h2><p>'+E(d.name)+'<br>Paid days: '+(x.days-x.lop)+' of '+x.days+' (LOP '+x.lop+')</p><table width="100%" border="1" cellpadding="6" style="border-collapse:collapse">'+ROWS.map(function(r){return'<tr><td>'+r[0]+'</td><td align="right">Rs '+x[r[1]].toFixed(2)+'</td></tr>'}).join('')+'</table><p><button onclick="print()">Print</button></p>');w.document.close()}
async function myslip(){try{slip(await api('payslip?month='+$('#sm').value))}catch(e){alert(e)}}
async function ph(i){var r=await fetch('/api/photo/'+i,{headers:{Authorization:'Bearer '+T}});open(URL.createObjectURL(await r.blob()))}
var pmn=new Date().toISOString().slice(0,7);
async function adm2(){var p=await api('punches2'),si=await api('sites'),pr=await api('payroll?month='+pmn),em=await api('employees');
 $('#ad2').innerHTML='<div class="c"><h2>Today: punches with selfie</h2><table>'+p.map(function(x){return'<tr><td>'+E(x.name)+'</td><td>'+x.type+'</td><td>'+new Date(x.ts).toLocaleTimeString()+'</td><td>'+x.mode+(x.site?': '+E(x.site):'')+(x.offline?' (offline)':'')+'</td><td>'+E(x.note)+'</td><td><a target="_blank" rel="noopener" href="https://maps.google.com/?q='+x.lat+','+x.lng+'">Map</a> <a href="#" onclick="ph('+x.id+');return false">Selfie</a></td></tr>'}).join('')+'</table></div>'+
 '<div class="c"><h2>Client sites (geofence)</h2><div class="r"><input id="sn" placeholder="Site name"><input id="sa" placeholder="Latitude"><input id="so" placeholder="Longitude"><input id="sr" placeholder="Radius m" value="200"><button onclick="addS()">Add</button></div><table>'+si.map(function(x){return'<tr><td>'+E(x.name)+'</td><td>'+x.lat+', '+x.lng+'</td><td>'+x.radius+' m</td><td><button class="x" onclick="delS('+x.id+')">Delete</button></td></tr>'}).join('')+'</table></div>'+
 '<div class="c"><h2>Payroll</h2><div class="r"><input id="pm" type="month" value="'+pmn+'" onchange="pmn=this.value;adm2()"><button onclick="runP()">Calculate</button><button class="o" onclick="finP()">Finalize and publish payslips</button><button onclick="csvP()">Export CSV</button></div>'+
 '<div class="r"><select id="ce">'+em.filter(function(x){return x.active}).map(function(x){return'<option value="'+x.id+'">'+E(x.name)+' (CTC '+x.ctc+')</option>'}).join('')+'</select><input id="cv" type="number" placeholder="Monthly CTC"><button onclick="setC()">Set CTC</button></div>'+
 '<table><tr><th>Name</th><th>LOP</th><th>Gross</th><th>Bonus</th><th>Other ded.</th><th>Net</th><th>Status</th><th></th></tr>'+pr.map(function(x){var d=x.data;return'<tr><td>'+E(x.name)+'</td><td>'+d.lop+'</td><td>'+d.gross+'</td><td><input size="6" id="b'+x.user_id+'" value="'+d.bonus+'"></td><td><input size="6" id="o'+x.user_id+'" value="'+d.other+'"></td><td><b>'+d.net+'</b></td><td>'+x.status+'</td><td>'+(x.status=='Final'?'':'<button onclick="adj('+x.user_id+')">Save</button>')+'</td></tr>'}).join('')+'</table><small>PF 12% of basic (capped at 15,000 basic), ESI 0.75% if gross is 21,000 or less, flat professional tax. TDS is not computed: enter it under Other deductions.</small></div>'}
async function addS(){try{await api('sites',{method:'POST',body:{name:$('#sn').value,lat:$('#sa').value,lng:$('#so').value,radius:$('#sr').value}});adm2()}catch(e){alert(e)}}
async function delS(i){await api('sites/'+i,{method:'DELETE'});adm2()}
async function setC(){await api('employees/'+$('#ce').value+'/ctc',{method:'PUT',body:{ctc:$('#cv').value}});adm2()}
async function runP(){try{await api('payroll/run',{method:'POST',body:{month:pmn}});adm2()}catch(e){alert(e)}}
async function adj(i){try{await api('payroll/adjust',{method:'POST',body:{user_id:i,month:pmn,bonus:$('#b'+i).value,other:$('#o'+i).value}});adm2()}catch(e){alert(e)}}
async function finP(){if(confirm('Lock '+pmn+' and publish payslips?')){await api('payroll/finalize',{method:'POST',body:{month:pmn}});adm2()}}
async function csvP(){var pr=await api('payroll?month='+pmn),c='Name,Net pay,Status\n'+pr.map(function(x){return'"'+x.name.replace(/"/g,'""')+'",'+x.net+','+x.status}).join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='payroll-'+pmn+'.csv';a.click()}
var H0=home;home=function(){H0();
 $('#s').insertAdjacentHTML('beforebegin','<div class="r"><input id="nt" placeholder="Visit note / client (optional)"></div><input id="sf" type="file" accept="image/*" capture="user" hidden onchange="doPunch()"><div><small>A selfie and your location are recorded with every punch.</small></div>');
 $('#l').insertAdjacentHTML('beforebegin','<div id="bal" class="r"></div>');bal();
 var m=new Date().toISOString().slice(0,7);
 $('#ad').insertAdjacentHTML('beforebegin','<div class="c"><h2>My payslip</h2><div class="r"><input id="sm" type="month" value="'+m+'"><button onclick="myslip()">View</button></div></div>');
 if(U.role=='admin'){$('#ad').insertAdjacentHTML('afterend','<div id="ad2"></div>');adm2()}sync()};
if(T&&U)home();
