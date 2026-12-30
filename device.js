'use strict';
const PIN_KEY='hogar-lyj-pin-v1',MASK_KEY='hogar-lyj-mask-v1';
let pinRecord=(()=>{try{const p=JSON.parse(localStorage.getItem(PIN_KEY)||'null');return p&&/^[0-9a-f]{32}$/.test(p.salt)&&/^[0-9a-f]{64}$/.test(p.hash)?p:null}catch{return null}})();
let privacyMasked=(()=>{try{return localStorage.getItem(MASK_KEY)==='1'}catch{return false}})();
let deviceLocked=false,lockBusy=false,lastActivity=Date.now(),updatePending=false,swRegistration=null,appUpdateChecking=false;
let failedPin=0,pinWaitUntil=0;
// Legacy PIN records contain salt/hash only. Use a six-digit default for
// automatic entry until one successful verification records the length locally.
const LEGACY_AUTO_PIN_LENGTH=6;
function validPINLength(n){return Number.isInteger(n)&&n>=4&&n<=8}
function automaticPINLength(){return validPINLength(pinRecord?.length)?pinRecord.length:LEGACY_AUTO_PIN_LENGTH}
function rememberPINLength(length){
 if(!pinRecord||!validPINLength(length)||pinRecord.length===length)return;
 const record={...pinRecord,length};
 try{localStorage.setItem(PIN_KEY,JSON.stringify(record));pinRecord=record}catch{/* Keep the verified existing PIN; never fail login just because metadata cannot be saved. */}
}
function hex(a){return Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')}
async function pinHash(pin,salt){const bytes=new TextEncoder().encode(pin),saltBytes=Uint8Array.from(salt.match(/../g),s=>parseInt(s,16));const key=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveBits']);return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:saltBytes,iterations:210000,hash:'SHA-256'},key,256)))}
function security(){return heading('Seguridad','Protección en esta tablet')+'<div class="card"><h3>Bloqueo por PIN</h3><p class="muted">'+(pinRecord?'PIN activo. Se verifica automáticamente al completar sus dígitos. Se solicita después de elegir el perfil y tras cinco minutos de inactividad.':'Sin PIN. Actívalo para restringir el acceso casual.')+'</p><div class="buttons" style="justify-content:flex-start">'+addBtn('pin',pinRecord?'Cambiar / quitar PIN':'Configurar PIN')+(pinRecord?addBtn('lock','Bloquear ahora'):'')+'</div><p class="mini">El PIN se guarda como verificación derivada en este navegador, no en Google. No cifra tus registros locales ni protege frente al acceso técnico a los datos del navegador. Utiliza también el bloqueo de pantalla de Android. Si olvidas el PIN, la recuperación puede exigir borrar datos locales y restaurar desde un respaldo.</p></div>'+section('Privacidad','<div class="card"><p>Valores '+(privacyMasked?'ocultos':'visibles')+' en las pantallas de consulta.</p>'+addBtn('visibility',privacyMasked?'Mostrar valores':'Ocultar valores')+'<p class="mini">No cifra datos ni oculta los campos al editar un registro.</p></div>')+section('Actualizaciones','<div class="card"><p>Versión 0.10 · La app busca versiones nuevas al abrir y volver al primer plano. Si estás editando, espera antes de recargar.</p>'+addBtn('update','Buscar actualización')+'</div>')+section('Respaldo privado','<div class="card"><p>Activa la copia automática en Nube y mantén una copia JSON descargada de vez en cuando.</p><div class="buttons" style="justify-content:flex-start"><button class="btn secondary" data-cloud-open>Nube</button><button class="btn secondary" data-export>Exportar respaldo</button></div></div>')}
function togglePrivacy(){privacyMasked=!privacyMasked;try{localStorage.setItem(MASK_KEY,privacyMasked?'1':'0')}catch{} render();notify(privacyMasked?'Valores ocultos en consultas.':'Valores visibles.')}
function pinModal(){
 const f=modal(pinRecord?'Administrar PIN':'Crear PIN','<div class="formgrid">'+(pinRecord?field('PIN actual','old','password','','required inputmode="numeric" autocomplete="off" pattern="[0-9]{4,8}" maxlength="8"'):'')+field('Nuevo PIN (4 a 8 dígitos)','pin','password','','inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4,8}" maxlength="8"')+field('Confirmar PIN','confirm','password','','inputmode="numeric" autocomplete="new-password" pattern="[0-9]{4,8}" maxlength="8"')+'</div>'+(pinRecord?'<label><input type="checkbox" name="remove"> Quitar protección por PIN</label>':'')+'<p class="mini">No compartas el PIN. Mantén siempre un respaldo privado actualizado.</p>');
 f.onsubmit=async e=>{e.preventDefault();const submit=f.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;try{if(!globalThis.crypto?.subtle)throw Error('El PIN requiere HTTPS.');const d=new FormData(f);if(pinRecord){if(Date.now()<pinWaitUntil)throw Error('Espera un momento antes de volver a intentar.');if(await pinHash(String(d.get('old')),pinRecord.salt)!==pinRecord.hash){registerPinFailure();throw Error('PIN incorrecto.')}failedPin=0;pinWaitUntil=0}
 if(pinRecord&&d.has('remove')){if(!confirm('¿Quitar la protección de esta tablet?'))return;localStorage.removeItem(PIN_KEY);pinRecord=null}
 else{const v=String(d.get('pin')||'');if(!/^\d{4,8}$/.test(v)||v!==d.get('confirm'))throw Error('El PIN debe tener entre 4 y 8 dígitos y coincidir.');const salt=hex(crypto.getRandomValues(new Uint8Array(16))),p={salt,hash:await pinHash(v,salt),length:v.length};localStorage.setItem(PIN_KEY,JSON.stringify(p));pinRecord=p}
 dialog.close();lastActivity=Date.now();render();notify(pinRecord?'PIN guardado en esta tablet.':'PIN desactivado.');
 }catch(e){notify(e.message||'No se pudo guardar el PIN.')}finally{submit.disabled=false}}
}
function registerPinFailure(){failedPin++;if(failedPin>=5)pinWaitUntil=Date.now()+Math.min(300000,30000*2**Math.min(4,failedPin-5))}
function lockDevice(){
 if(!pinRecord||deviceLocked||(profileGateOpen&&!pendingProfileEntry))return;
 deviceLocked=true;
 const gate=document.getElementById('lock-dialog');if(!gate)return;
 document.body.classList.add('device-locked');gate.showModal();
 const inp=gate.querySelector('input');
 inp.value='';inp.disabled=false;
 gate.querySelector('[type=submit]').disabled=false;
 gate.querySelector('#lock-message').textContent='';
 inp.focus();
}
async function autoUnlockPIN(){
 if(!deviceLocked||lockBusy||!pinRecord)return;
 const inp=document.getElementById('unlock-pin');
 if(/^\d{4,8}$/.test(inp.value)&&inp.value.length===automaticPINLength())await unlockDevice(null,true);
}
async function unlockDevice(e,automatic=false){
 e?.preventDefault();
 if(!deviceLocked||lockBusy||!pinRecord)return;
 const gate=document.getElementById('lock-dialog'),inp=gate.querySelector('input'),msg=gate.querySelector('#lock-message'),submit=gate.querySelector('[type=submit]');
 if(Date.now()<pinWaitUntil){msg.textContent='Espera '+Math.ceil((pinWaitUntil-Date.now())/1000)+' segundos.';return}
 const value=String(inp.value);
 if(!/^\d{4,8}$/.test(value)){msg.textContent='Introduce entre 4 y 8 dígitos.';return}
 lockBusy=true;inp.disabled=true;submit.disabled=true;msg.textContent='Verificando…';
 let focusAfter=false,selectAfter=false;
 try{
  if(await pinHash(value,pinRecord.salt)!==pinRecord.hash){
   registerPinFailure();focusAfter=true;
   // Only on legacy migration, allow a longer existing PIN to be completed manually.
   // Every failed automatic or manual verification counts toward the same limit.
   if(automatic&&!validPINLength(pinRecord.length)&&value.length<8){
    msg.textContent='PIN incorrecto. Revisa los dígitos y vuelve a intentar.';
    selectAfter=true;
   }else{msg.textContent='PIN incorrecto.';inp.value=''}
   if(Date.now()<pinWaitUntil)msg.textContent='Demasiados intentos. Espera '+Math.ceil((pinWaitUntil-Date.now())/1000)+' segundos.';
   return;
  }
  rememberPINLength(value.length);
  failedPin=0;pinWaitUntil=0;deviceLocked=false;lastActivity=Date.now();
  gate.close();document.body.classList.remove('device-locked');inp.value='';
  finishProfileUnlock();scheduleAutoSync(300);maybeReloadUpdate();
 }catch{msg.textContent='No se pudo verificar el PIN.';focusAfter=true}
 finally{lockBusy=false;inp.disabled=false;submit.disabled=false;if(focusAfter&&deviceLocked){inp.focus();if(selectAfter)inp.select?.()}}
}
function bootDevice(){
 const lock=document.getElementById('lock-dialog');lock.addEventListener('cancel',e=>e.preventDefault());lock.querySelector('form').addEventListener('submit',unlockDevice);
 document.getElementById('unlock-pin').addEventListener('input',autoUnlockPIN);
 for(const type of ['pointerdown','keydown','touchstart'])document.addEventListener(type,()=>{if(!deviceLocked)lastActivity=Date.now()},{passive:true});
 // Do not ask for the PIN on the welcome screen; the selected profile requests it.
 setInterval(()=>{if(pinRecord&&!profileGateOpen&&!deviceLocked&&Date.now()-lastActivity>300000)lockDevice();checkAppUpdate(false)},60000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(pinRecord&&!profileGateOpen&&Date.now()-lastActivity>300000)lockDevice();checkAppUpdate(false);scheduleAutoSync(300)}});
 dialog.addEventListener('close',()=>{maybeReloadUpdate();scheduleAutoSync(750)});
 if('serviceWorker'in navigator&&location.protocol!=='file:'){
  let controlled=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled){updatePending=true;maybeReloadUpdate()}else controlled=true});
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{swRegistration=reg;checkAppUpdate(false)}).catch(()=>{});
 }
}
function maybeReloadUpdate(){if(!updatePending)return;if(dialog.open||deviceLocked||cloudBusy){notify('Actualización lista. Se aplicará al terminar la operación.');return}updatePending=false;location.reload()}
async function checkAppUpdate(manual){if(!swRegistration){if(manual)notify('La actualización se comprueba al reabrir la app con internet.');return}if(appUpdateChecking||!navigator.onLine)return;appUpdateChecking=true;try{await swRegistration.update();if(manual)notify(updatePending?'Actualización lista.':'Búsqueda de actualizaciones completada.')}catch{if(manual)notify('No se pudo buscar actualizaciones.')}finally{appUpdateChecking=false;maybeReloadUpdate()}}
