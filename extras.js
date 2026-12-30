'use strict';
// Extension data is optional in older backups. Device PIN and cloud credentials are never exported.
const ROOMS=['Sala y comedor','Cocina','Habitaciones','Baños','Lavandería','Acabados','Otros'];
const INSPECTION=['Puerta de entrada y cerraduras','Pisos y enchapes','Muros y pintura','Ventanas y vidrios','Puertas interiores','Tomacorrientes e iluminación','Agua y desagües','Sanitarios y grifería','Cocina y zona de lavado','Medidores y servicios','Llaves, acta y garantías'];
function extraDefaults(){return {furniture:[],visits:[],tasks:INSPECTION.map((name,i)=>({id:'check-'+i,name,done:false,note:''})),reminders:[],furnitureBudget:0}}
function shortText(v,n=300){return typeof v==='string'&&v.length<=n}
function validExtra(x){
 if(!x||!isMoney(x.furnitureBudget))return false;
 const list=(a,fn)=>Array.isArray(a)&&a.length<=250&&a.every(v=>v&&shortText(v.id,100)&&fn(v))&&new Set(a.map(v=>v.id)).size===a.length;
 return list(x.furniture,v=>shortText(v.name,100)&&ROOMS.includes(v.room)&&isMoney(v.budget)&&isMoney(v.paid)&&typeof v.bought==='boolean'&&shortText(v.note))&&
 list(x.visits,v=>shortText(v.name,100)&&validDate(v.date)&&shortText(v.note)&&Number.isInteger(v.progress)&&v.progress>=0&&v.progress<=100&&Array.isArray(v.photos)&&v.photos.length<=10&&v.photos.every(validateReceipt))&&
 list(x.tasks,v=>shortText(v.name,100)&&typeof v.done==='boolean'&&shortText(v.note))&&
 list(x.reminders,v=>shortText(v.name,100)&&validDate(v.date)&&typeof v.done==='boolean'&&shortText(v.note));
}
const line=(label,value)=>'<div class="summaryline"><span>'+label+'</span><b>'+value+'</b></div>';
const addBtn=(k,label)=>'<button class="btn secondary" data-extra="'+k+'">'+label+'</button>';
const dateDays=(a,b)=>Math.round((Date.parse(a+'T12:00:00')-Date.parse(b+'T12:00:00'))/86400000);
function reminderItems(){const now=today();return [...state.payments.filter(p=>p.paid<p.amount).map(p=>({name:p.name,date:p.due,note:money(p.amount-p.paid)+' pendiente',id:'payment-'+p.id})),...state.extras.reminders.filter(r=>!r.done),...(state.settings.price?[{id:'delivery',name:'Entrega estimada',date:state.settings.delivery,note:'Por confirmar con la constructora'},{id:'subsidy',name:'Subsidio proyectado',date:state.settings.subsidyDate,note:'Por confirmar'},{id:'loan',name:'Crédito proyectado',date:state.settings.loanDate,note:'Por confirmar'}]:[])].sort((a,b)=>a.date.localeCompare(b.date)).filter(r=>validDate(r.date));}
function remindersCard(){let rs=reminderItems().filter(r=>dateDays(r.date,today())<=15);if(!rs.length)return '<div class="card"><small>No hay vencimientos en los próximos 15 días.</small></div>';return '<div class="rows">'+rs.slice(0,6).map(r=>'<div class="item"><div class="grow"><strong>'+esc(r.name)+'</strong><small>'+date(r.date)+' · '+esc(r.note||'')+'</small></div><span class="status '+(r.date<today()?'late':'partial')+'">'+(r.date<today()?'Vencido':r.date===today()?'Hoy':dateDays(r.date,today())+' días')+'</span></div>').join('')+'</div>'}
function monthCount(start,end){if(start>end)return 0;const s=start.split('-').map(Number),e=end.split('-').map(Number);return (e[0]-s[0])*12+e[1]-s[1]+1}
function forecast(data,now=today()){
 const s=data.settings,monthNow=now.slice(0,7);
 // Count future full months only: current month deposits may already be included in the actual balance.
 const d=new Date(Number(monthNow.slice(0,4)),Number(monthNow.slice(5,7)),1),next=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01';
 const start=next>s.savingsStart?next:s.savingsStart,months=monthCount(start,s.delivery);
 const actual=sum(data.savings.map(v=>(v.type==='deposit'?1:-1)*v.amount)),planned=months*s.monthlySavings;
 const scheduled=sum(data.payments.filter(p=>p.type==='vivienda').map(p=>p.amount));
 const remaining=sum(data.payments.map(p=>p.amount-p.paid));
 const paymentsBefore=sum(data.payments.filter(p=>p.due<=s.delivery).map(p=>p.amount-p.paid));
 const required=Math.max(0,s.price-scheduled-s.subsidy-s.extraToPrice);
 const furnitureOutstanding=sum(data.extras.furniture.map(f=>Math.max(0,f.budget-f.paid)));
 return {actual,planned,months,remaining,paymentsBefore,required,gap:Math.max(0,required-s.loan),furnitureOutstanding,projected:actual+planned}
}
function projections(){const f=forecast(state),s=state.settings;
 return heading('Proyecciones','Escenarios hasta la entrega', '<button class="btn secondary" data-settings>Editar supuestos</button>')+
 '<div class="hero"><div class="eyebrow">Ahorro proyectado al '+date(s.delivery)+'</div><div class="value money">'+money(f.projected)+'</div><small>Saldo actual + '+f.months+' aportes desde el siguiente mes completo</small></div><div class="grid">'+metric('Ahorro registrado',money(f.actual))+metric('Aportes futuros',money(f.planned))+metric('Cuotas pendientes',money(f.remaining),'Incluye notaría')+metric('Brecha de financiación',money(f.gap),'Con subsidio y crédito estimados')+'</div>'+
 section('Escenario de uso del ahorro','<div class="card">'+line('Saldo proyectado antes de retiros',money(f.projected))+line('Si cubren cuotas hasta entrega con ese ahorro',money(f.projected-f.paymentsBefore))+line('Si además cubren amoblamiento pendiente',money(f.projected-f.paymentsBefore-f.furnitureOutstanding))+'<p class="mini">Estos son escenarios separados del registro real. Si pagan las cuotas con sus ingresos, no es necesario descontarlas del ahorro.</p></div>')+
 section('Cierre financiero','<div class="card">'+line('Precio contractual',money(s.price))+line('Subsidio estimado',money(s.subsidy))+line('Crédito previsto',money(s.loan))+line('Crédito requerido según plan',money(f.required))+'<button class="btn secondary full" data-nav="finance">Ver simulación de crédito</button></div>')+'<div class="note">No se asumen rendimientos, inflación ni aprobación del subsidio. Aportes futuros desde el mes siguiente para no duplicar el ahorro ya registrado este mes.</div>'
}
let homeSection='furniture';
function futureHome(){
 const buttons=[['furniture','Amoblamiento'],['visits','Avance de obra'],['tasks','Recepción']].map(([v,l])=>'<button data-home-section="'+v+'" class="'+(v===homeSection?'active':'')+'">'+l+'</button>').join('');
 let body='';
 if(homeSection==='furniture'){
  const list=state.extras.furniture,plan=sum(list.map(f=>f.budget)),actual=sum(list.map(f=>f.paid)),limit=state.extras.furnitureBudget;
  body='<div class="grid">'+metric('Presupuesto definido',money(limit))+metric('Cotizaciones',money(plan))+metric('Pagado',money(actual))+metric('Pendiente estimado',money(sum(list.map(f=>Math.max(0,f.budget-f.paid)))))+'</div>'+section('Presupuesto','<div class="card">'+line('Margen frente a cotizaciones',limit?money(limit-plan):'Sin límite definido')+addBtn('budget','Editar presupuesto')+'<p class="mini">Los gastos no modifican el saldo de ahorro automáticamente; registra un retiro si corresponde.</p></div>')+section('Lista de compras','<div class="rows">'+(list.length?list.map(f=>'<div class="item"><div class="grow"><strong>'+esc(f.name)+'</strong><small>'+esc(f.room)+' · '+(f.bought?'Comprado':'Por comprar')+(f.note?' · '+esc(f.note):'')+'</small></div><div class="amount money">'+money(f.budget)+'</div><button class="btn plain" data-extra="furniture" data-id="'+esc(f.id)+'">Editar</button></div>').join(''):'<div class="empty">Agrega muebles, electrodomésticos y acabados.</div>')+'</div>',addBtn('furniture','+ Artículo'));
 }else if(homeSection==='visits'){
  const list=state.extras.visits.slice().sort((a,b)=>b.date.localeCompare(a.date));
  body=(list.length?'<div class="card"><div class="between"><b>Avance observado</b><strong>'+list[0].progress+'%</strong></div>'+progress(list[0].progress,100)+'<small>Último registro personal, no certificación de la constructora.</small></div>':'')+section('Diario de construcción','<div class="rows">'+(list.length?list.map(v=>'<div class="item"><div class="grow"><strong>'+esc(v.name)+'</strong><small>'+date(v.date)+' · '+v.progress+'%</small><p class="mini">'+esc(v.note)+'</p>'+v.photos.map(p=>'<p class="mini">'+externalLink(p.url,p.name)+'</p>').join('')+'</div><button class="btn plain" data-extra="visits" data-id="'+esc(v.id)+'">Editar</button></div>').join(''):'<div class="empty">Registra visitas, avances y fotografías privadas de Drive.</div>')+'</div>',addBtn('visits','+ Visita'));
 }else{
  const list=state.extras.tasks,n=list.filter(t=>t.done).length;
  body='<div class="card"><div class="between"><b>Verificaciones completadas</b><strong>'+n+' / '+list.length+'</strong></div>'+progress(n,list.length)+'</div>'+section('Lista de recepción','<div class="rows">'+list.map(t=>'<div class="item"><button class="check-btn '+(t.done?'checked':'')+'" data-extra="toggle-task" data-id="'+esc(t.id)+'" aria-label="Marcar '+esc(t.name)+'">'+(t.done?svg('check'):'')+'</button><div class="grow"><strong>'+esc(t.name)+'</strong><small>'+esc(t.note)+'</small></div><button class="btn plain" data-extra="tasks" data-id="'+esc(t.id)+'">Editar</button></div>').join('')+'</div>',addBtn('tasks','+ Verificación'));
 }
 return heading('Futuro hogar','Compras, construcción y recepción')+'<div class="seg">'+buttons+'</div>'+body;
}
function remindersPage(){
 const list=state.extras.reminders.slice().sort((a,b)=>a.date.localeCompare(b.date));
 return heading('Recordatorios','Vencimientos y tareas de la vivienda',addBtn('reminders','+ Recordatorio'))+section('Próximos 15 días',remindersCard())+section('Recordatorios propios','<div class="rows">'+(list.length?list.map(r=>'<div class="item"><button class="check-btn '+(r.done?'checked':'')+'" data-extra="toggle-reminder" data-id="'+esc(r.id)+'" aria-label="Marcar '+esc(r.name)+'">'+(r.done?svg('check'):'')+'</button><div class="grow"><strong>'+esc(r.name)+'</strong><small>'+date(r.date)+' · '+esc(r.note)+'</small></div><button class="btn plain" data-extra="reminders" data-id="'+esc(r.id)+'">Editar</button></div>').join(''):'<div class="empty">No hay recordatorios personalizados.</div>')+'</div>')+section('Calendario de Android','<div class="card"><p class="mini">Exporta las próximas fechas a un archivo de calendario con alarmas de un día antes. Importa en tu calendario compatible y revisa que las alertas estén activadas; la app web no garantiza avisos con la tablet cerrada. Evita importar dos veces las mismas fechas.</p>'+addBtn('ics','Exportar calendario .ics')+'</div>');
}
function more(){return heading('Más','Todo para organizar nuestro hogar')+'<div class="grid">'+[['finance','Crédito','Simulación hipotecaria'],['projections','Proyecciones','Ahorros y brecha'],['future','Futuro hogar','Compras, avance y recepción'],['reminders','Recordatorios','Vencimientos y calendario'],['docs','Documentos','Soportes y respaldos'],['security','Seguridad','PIN y privacidad']].map(([k,l,d])=>'<button class="card menu-card" data-nav="'+k+'">'+svg(k)+'<strong>'+l+'</strong><small>'+d+'</small></button>').join('')+'</div>'}
function setExtra(k,v,msg){return save({...state,extras:{...state.extras,[k]:v}},msg)}
function extraModal(kind,id){
 if(kind==='budget'){const f=modal('Presupuesto de amoblamiento',field('Presupuesto total COP','budget','number',state.extras.furnitureBudget,'required min="0" max="1000000000000" step="1"'));f.onsubmit=e=>{e.preventDefault();if(setExtra('furnitureBudget',Number(new FormData(f).get('budget')),'Presupuesto guardado.'))dialog.close()};return}
 const isFurniture=kind==='furniture',isVisit=kind==='visits',isReminder=kind==='reminders';
 let p=state.extras[kind].find(v=>v.id===id)||{id:uid(),name:'',note:'',room:ROOMS[0],budget:0,paid:0,bought:false,done:false,date:today(),progress:0,photos:[]},photos=[...(p.photos||[])],uploading=false;
 let body='<div class="formgrid">'+field('Nombre','name','text',p.name,'required maxlength="100"');
 if(isFurniture)body+=selectField('Espacio','room',ROOMS.map(x=>[x,x]),p.room)+field('Precio estimado COP','budget','number',p.budget,'required min="0" max="1000000000000" step="1"')+field('Pagado COP','paid','number',p.paid,'required min="0" max="1000000000000" step="1"');
 if(isVisit||isReminder)body+=field('Fecha','date','date',p.date,'required');
 if(isVisit)body+=field('Avance observado (%)','progress','number',p.progress,'required min="0" max="100" step="1"');
 body+=textArea('Nota / observaciones','note',p.note)+'</div>';
 if(isFurniture)body+='<label><input type="checkbox" name="bought" '+(p.bought?'checked':'')+'> Comprado</label>';
 if(isVisit)body+='<div class="receipt-area"><h3>Fotos privadas</h3><div id="visit-photos"></div><label for="visit-link">Enlace de Drive</label><input id="visit-link" type="url" maxlength="500"><div class="buttons"><button type="button" class="btn secondary" id="visit-add">Añadir enlace</button><button type="button" class="btn secondary" id="visit-upload">Subir foto</button></div><input id="visit-file" hidden type="file" accept="image/jpeg,image/png,image/webp"><p class="mini">Las fotos se guardan en Drive; los enlaces quedan en la visita. Máx. 5 MB.</p></div>';
 const f=modal(isFurniture?'Artículo':isVisit?'Registro de visita':isReminder?'Recordatorio':'Verificación',body,'Guardar',!!id);
 if(isVisit){
   const list=f.querySelector('#visit-photos'),inp=f.querySelector('#visit-link'),file=f.querySelector('#visit-file');
   const draw=()=>{list.innerHTML=photos.map((r,i)=>'<div class="summaryline">'+externalLink(r.url,r.name)+'<button type="button" class="btn plain" data-remove-photo="'+i+'">Quitar</button></div>').join('')};draw();
   list.onclick=e=>{const b=e.target.closest('[data-remove-photo]');if(b&&!uploading){photos.splice(Number(b.dataset.removePhoto),1);draw()}};
   f.querySelector('#visit-add').onclick=()=>{let url=inp.value.trim();if(!receiptUrl(url)||photos.length>=10||photos.some(r=>r.url===url)){notify('Introduce un enlace de Drive distinto (máximo 10 fotos).');return}photos.push({name:'Foto '+(photos.length+1),url,date:today()});inp.value='';draw()};
   f.querySelector('#visit-upload').onclick=()=>{if(!cloudConnected()||!state.drive?.construction){notify('Conecta Google y crea la estructura privada de carpetas.');return}if(photos.length>=10){notify('Máximo 10 fotos por visita.');return}file.click()};
   file.onchange=async()=>{const item=file.files[0];file.value='';if(!item||uploading)return;uploading=true;const submit=f.querySelector('[type=submit]');submit.disabled=true;try{if(!['image/jpeg','image/png','image/webp'].includes(item.type))throw Error('Selecciona una imagen.');photos.push(await uploadPrivateFile(item,'Visita de obra',state.drive.construction));draw();notify('Foto cargada. Guarda la visita.')}catch(e){notify(e.message)}finally{uploading=false;submit.disabled=false}};
 }
 f.onsubmit=e=>{e.preventDefault();if(uploading)return;const d=new FormData(f),name=String(d.get('name')||'').trim();if(!name)return;const q={id:p.id,name,note:String(d.get('note')||'').trim()};
 if(isFurniture)Object.assign(q,{room:d.get('room'),budget:Number(d.get('budget')),paid:Number(d.get('paid')),bought:d.has('bought')});
 else if(isVisit){if(f.querySelector('#visit-link').value.trim()){notify('Pulsa Añadir enlace antes de guardar.');return}Object.assign(q,{date:d.get('date'),progress:Number(d.get('progress')),photos})}
 else if(isReminder)Object.assign(q,{date:d.get('date'),done:!!p.done});else q.done=!!p.done;
 if(setExtra(kind,id?state.extras[kind].map(v=>v.id===id?q:v):[...state.extras[kind],q],'Registro guardado.'))dialog.close()
 };
 if(id)f.querySelector('[data-delete]').onclick=()=>{if(!uploading&&confirm('¿Eliminar el registro? Los archivos de Drive no se borrarán.')){if(setExtra(kind,state.extras[kind].filter(v=>v.id!==id),'Registro eliminado.'))dialog.close()}};
}
function downloadBlob(text,name,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function icsEscape(v){return String(v).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;')}
function calendarICS(){const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nuestro Hogar LyJ//Recordatorios//ES','CALSCALE:GREGORIAN'];for(const v of reminderItems().filter(x=>x.date>=today())){rows.push('BEGIN:VEVENT','UID:'+icsEscape(v.id)+'@nuestro-hogar-lyj','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'),'DTSTART;VALUE=DATE:'+v.date.replace(/-/g,''),'SUMMARY:'+icsEscape(v.name),'DESCRIPTION:'+icsEscape(v.note||''),'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:Recordatorio Nuestro Hogar LyJ','END:VALARM','END:VEVENT')}rows.push('END:VCALENDAR');return rows.join('\r\n')+'\r\n'}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.homeSection){homeSection=d.homeSection;render();return}if(!d.extra)return;if(d.extra==='toggle-task'||d.extra==='toggle-reminder'){const k=d.extra==='toggle-task'?'tasks':'reminders';setExtra(k,state.extras[k].map(v=>v.id===d.id?{...v,done:!v.done}:v),'Registro actualizado.')}else if(d.extra==='ics'){downloadBlob(calendarICS(),'Nuestro_Hogar_LyJ_Calendario.ics','text/calendar;charset=utf-8');notify('Calendario exportado.')}else if(d.extra==='pin')pinModal();else if(d.extra==='lock')lockDevice();else if(d.extra==='visibility'){togglePrivacy()}else if(d.extra==='update')checkAppUpdate(true);else extraModal(d.extra,d.id)});
