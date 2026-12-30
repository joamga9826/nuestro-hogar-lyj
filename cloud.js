'use strict';
// Public OAuth client identifier, shared with the existing household app on the same authorized origin.
// No client secret, API key, token, email, sheet ID or private project data is embedded.
const CLOUD_CLIENT='360091898748-19o4qb48id4i3a984tgh9jn151o5hmed.apps.googleusercontent.com';
const CLOUD_APP='360091898748';
const CLOUD_SCOPE_DRIVE='https://www.googleapis.com/auth/drive.file';
const CLOUD_SCOPE_EMAIL='https://www.googleapis.com/auth/userinfo.email';
const CLOUD_SCOPES=CLOUD_SCOPE_DRIVE+' '+CLOUD_SCOPE_EMAIL;
const CLOUD_KEY='hogar-lyj-cloud-v1';
const JOURNAL_HEADER=['FECHA','REVISION','PADRE','CUENTA','ESTADO_JSON'];
const CLOUD_FOLDERS=[['receipts','Comprobantes de pago'],['contracts','Documentos contractuales'],['subsidies','Subsidios'],['mortgage','Crédito hipotecario'],['delivery','Escrituración y entrega'],['construction','Avance de construcción'],['furniture','Amoblamiento y cotizaciones']];
let cloudSession=null,cloudBusy=false,cloudPickerKey='',cloudPickerReady=false,cloudMessage='';
let cloudPrefs=(()=>{try{const p=JSON.parse(localStorage.getItem(CLOUD_KEY)||'{}');return {sheetId:validGoogleId(p.sheetId)?p.sheetId:'',revision:typeof p.revision==='string'?p.revision:'',hash:typeof p.hash==='string'?p.hash:'',auto:p.auto!==false,lastSync:typeof p.lastSync==='string'?p.lastSync:'',accountEmail:normalizeAccount(p.accountEmail)}}catch{return {sheetId:'',revision:'',hash:'',auto:true,lastSync:'',accountEmail:''}}})();
function normalizeAccount(x){return typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim())?x.trim().toLowerCase():''}
function validGoogleId(x){return typeof x==='string'&&/^[A-Za-z0-9_-]{8,120}$/.test(x)}
function rememberCloud(p){cloudPrefs={...cloudPrefs,...p};try{localStorage.setItem(CLOUD_KEY,JSON.stringify(cloudPrefs))}catch{notify('No se pudo guardar la configuración de conexión.')}} 
function cloudConnected(){return !!(cloudSession&&cloudSession.token&&Date.now()<cloudSession.expires)}
function updateCloudHeader(){
 const el=document.getElementById('cloud-head-text');if(!el)return;
 const connected=cloudConnected(),quick=!connected&&!!currentAccountHint();
 el.textContent=cloudBusy?'Nube …':quick?'Reconectar':cloudPrefs.sheetId?(connected?(autoIssue?'Nube !':syncDirty?'Nube ↑':'Nube ✓'):'Conectar'):'Nube';
 const button=el.closest('button');button.classList.toggle('connected',connected);
 button.setAttribute('aria-label',quick?'Reconectar Google con la cuenta recordada':'Conexión privada con Google');
 button.title=quick?'Continuar con la cuenta recordada':'Abrir opciones de Google';
 const status=document.getElementById('sync-indicator');if(status)status.textContent=cloudBusy?'Sincronizando':autoIssue?'Revisar nube':cloudPrefs.sheetId?(connected?(syncDirty?'Cambios pendientes':cloudPrefs.lastSync?'Copia al día':'Hoja vinculada'):'Copia pendiente de conexión'):'Local';
}
function cloudHeaderAction(){if(!cloudBusy&&!cloudConnected()&&currentAccountHint())signInGoogle(false,true);else showCloud()}

function driveURL(id){return 'https://drive.google.com/drive/folders/'+encodeURIComponent(id)}
function sheetURL(id){return 'https://docs.google.com/spreadsheets/d/'+encodeURIComponent(id)+'/edit'}
function externalLink(url,label,cls='drive-link'){return '<a class="'+cls+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>'}
function drivePanel(){
const d=state.drive||{},root=d.root?externalLink(driveURL(d.root),'Abrir carpeta principal en Drive'):'La carpeta aún no está configurada.';
const items=CLOUD_FOLDERS.map(([k,name])=>d[k]?'<div class="summaryline"><span>'+esc(name)+'</span>'+externalLink(driveURL(d[k]),'Abrir')+'</div>':'').join('');
return '<div class="card"><p class="muted" style="font-size:12px">'+root+'</p>'+items+'<div class="cloud-actions"><button class="btn secondary" data-cloud-open>Configurar carpeta y sincronización</button></div><p class="cloud-note">Los permisos los controla Google Drive. Comparte la carpeta mediante Drive solo con las cuentas que corresponda.</p></div>'
}
async function googleRequest(url,opts={},tokenOverride=''){
if(!tokenOverride&&(profileGateOpen||deviceLocked))throw Error('Termina el ingreso antes de acceder a Google Drive o Sheets.');
const token=tokenOverride||(cloudConnected()?cloudSession.token:'');
if(!token)throw Error('Conecta tu cuenta de Google primero.');
let res;
try{res=await fetch(url,{...opts,headers:{...(opts.headers||{}),Authorization:'Bearer '+token}})}catch{throw Error('No se pudo conectar con Google. Revisa la conexión e inténtalo de nuevo.')}
if(!res.ok){
if(res.status===401){if(!tokenOverride){cloudSession=null;updateCloudHeader()}throw Error('La sesión de Google venció. Vuelve a conectar tu cuenta.')}
if(res.status===403)throw Error('Google no autorizó el acceso a este archivo. Comprueba los permisos y selecciónalo con Google Picker.');
if(res.status===404)throw Error('Google no encontró el archivo o la cuenta no tiene acceso.');
throw Error('Google no pudo completar la operación (código '+res.status+').')
}
if(res.status===204)return {};
return await res.json();
}
const jsonRequest=(method,value)=>({method,headers:{'Content-Type':'application/json;charset=utf-8'},body:JSON.stringify(value)});
function cloudAccountUI(){
 const remembered=currentAccountHint(),connected=cloudConnected();
 if(connected)return '<p><b>'+esc(cloudSession.email)+'</b></p><p class="cloud-note">Cuenta recordada para este perfil. No se guardan contraseñas ni tokens de acceso.</p><div class="cloud-actions"><button class="btn secondary" data-cloud-cmd="signout">Desconectar Google</button><button class="btn secondary" data-cloud-cmd="change-account">Cambiar cuenta</button><button class="btn plain" data-cloud-cmd="forget-account">Olvidar cuenta</button></div>';
 if(remembered)return '<p class="muted">Cuenta recordada: <b>'+esc(remembered)+'</b></p><div class="cloud-actions"><button class="btn" data-cloud-cmd="signin">Continuar con Google</button><button class="btn secondary" data-cloud-cmd="change-account">Cambiar cuenta</button><button class="btn plain" data-cloud-cmd="forget-account">Olvidar cuenta</button></div><p class="cloud-note">Al volver a entrar por tu perfil se intentará la conexión. Google puede volver a solicitar permisos si vence la autorización o cambia la cuenta.</p>';
 return '<p class="muted">Conecta tu cuenta de Google para asociarla a este perfil y sincronizar.</p><button class="btn" data-cloud-cmd="signin">Conectar con Google</button>';
}

function showCloud(){
const sheet=cloudPrefs.sheetId?'<p>Hoja seleccionada: '+externalLink(sheetURL(cloudPrefs.sheetId),'Abrir hoja privada','cloud-link')+'</p><p class="cloud-note">'+(cloudPrefs.revision?'Hay una revisión de nube vinculada a este dispositivo.':'Primero recibe los datos de la hoja o crea una nueva.')+'</p>':'<p class="muted">No hay una hoja privada seleccionada.</p>';
const root=state.drive?.root?externalLink(driveURL(state.drive.root),'Abrir carpeta principal','cloud-link'):'No hay carpeta principal.';
const receipts=state.drive?.receipts?externalLink(driveURL(state.drive.receipts),'Abrir comprobantes','cloud-link'):'No hay carpeta de comprobantes.';
dialog.innerHTML='<div class="modal" id="cloud-panel"><header><h3>Conexión privada</h3><button type="button" class="close" data-close aria-label="Cerrar">×</button></header><div class="cloud-card"><h3>Cuenta de Google</h3>'+cloudAccountUI()+'</div><div class="cloud-card"><h3>Datos compartidos en Sheets</h3>'+sheet+'<div class="cloud-actions"><button class="btn" data-cloud-cmd="create-sheet">Crear hoja privada</button><button class="btn secondary" data-cloud-cmd="pick-sheet">Elegir hoja en Drive</button></div><div style="margin-top:12px"><label for="cloud-sheet-link">Enlace o ID de hoja existente</label><input id="cloud-sheet-link" placeholder="https://docs.google.com/spreadsheets/d/…" value="'+esc(cloudPrefs.sheetId)+'"><div class="cloud-actions"><button class="btn secondary" data-cloud-cmd="use-sheet">Vincular hoja</button></div></div><div class="cloud-actions"><button class="btn" data-cloud-cmd="upload">Subir cambios</button><button class="btn secondary" data-cloud-cmd="download">Recibir cambios</button></div><div style="margin-top:12px"><label><input type="checkbox" id="auto-sync-toggle" '+(cloudPrefs.auto?'checked':'')+'> Sincronizar cambios automáticamente</label><p class="cloud-note">'+esc(autoStatusText())+'</p></div><div class="cloud-actions"><button class="btn" data-cloud-cmd="setup-auto">Preparar respaldo automático</button></div><p class="cloud-note">La copia funciona con la app abierta, conexión a internet, cuenta autorizada y hoja vinculada. Si la sesión vence, pulsa Reconectar; al abrir de nuevo, usa tu perfil para entrar y conectar en el mismo paso. Los cambios se guardan primero en la tablet; no se reemplazan automáticamente si existe un conflicto.</p></div><div class="cloud-card"><h3>Carpetas y soportes de Drive</h3><p>'+root+'</p><p>'+receipts+'</p><div class="cloud-actions"><button class="btn" data-cloud-cmd="folders">Crear estructura privada</button><button class="btn secondary" data-cloud-cmd="pick-folder">Elegir carpeta de comprobantes</button></div><p class="cloud-note">Comparte la hoja y la carpeta con la otra cuenta directamente en Google. La app no hace públicas las carpetas ni amplía permisos automáticamente.</p></div><div class="cloud-card"><h3>Google Picker (opcional)</h3><label for="cloud-picker-key">Clave de API restringida para Picker</label><input id="cloud-picker-key" type="password" autocomplete="off" value="'+esc(cloudPickerKey)+'" placeholder="Solo para seleccionar archivos existentes"><p class="cloud-note">Usa tu clave de navegador ya configurada para Google Picker si es necesario. Se mantiene únicamente durante esta sesión. No compartas contraseñas ni claves secretas por chat.</p></div><p class="note" id="cloud-status">'+esc(cloudMessage||'Los registros siguen guardados en este dispositivo. Desconectar Google no borra los datos locales.')+'</p></div>';
if(!dialog.open)dialog.showModal();
dialog.querySelectorAll('[data-cloud-cmd]').forEach(b=>{if(cloudBusy)b.disabled=true});const t=dialog.querySelector('#auto-sync-toggle');t.onchange=()=>{rememberCloud({auto:t.checked});autoIssue='';updateCloudHeader();scheduleAutoSync(300);notify(t.checked?'Sincronización automática activada.':'Sincronización automática pausada.')};t.disabled=cloudBusy;
}
function refreshCloud(){if(profileGateOpen)renderProfileGate();updateCloudHeader();if(dialog.open&&dialog.querySelector('#cloud-panel'))showCloud();if(typeof page!=='undefined'&&page==='docs')render()}
function acceptKey(){const k=dialog.querySelector('#cloud-picker-key');if(k)cloudPickerKey=k.value.trim()}
function cloudStart(message){if(cloudBusy)return false;acceptKey();cloudBusy=true;cloudMessage=message;refreshCloud();return true}
function cloudEnd(message){cloudBusy=false;cloudMessage=message;refreshCloud();notify(message);scheduleAutoSync(900);if(typeof maybeReloadUpdate==='function')maybeReloadUpdate()}
function googleAuthOptions(change=false,requestedProfile=activeProfile||pendingProfile){
 const hint=change?'':profileHint(requestedProfile);
 return hint?{prompt:'',login_hint:hint}:{prompt:'select_account',login_hint:''};
}
let authSequence=0;
function signInGoogle(change=false,fromHeader=false,requestedProfile=activeProfile||pendingProfile){
 if(!navigator.onLine){const msg='No hay internet. Tus cambios siguen guardados en la tablet.';notify(msg);profileAuthFailed(msg,requestedProfile);return}
 if(!cloudStart('Solicitando autorización a Google…'))return;
 const api=window.google?.accounts?.oauth2,attempt=++authSequence,options=googleAuthOptions(change,requestedProfile),expected=options.login_hint,previous=cloudSession,previousHint=profileHint(requestedProfile);
 const finishError=(message)=>{
  if(attempt!==authSequence)return;
  authSequence++;
  cloudSession=previous;
  cloudEnd(message);
  profileAuthFailed(message,requestedProfile);
  if(fromHeader&&!dialog.open)showCloud();
 };
 if(!api){finishError('Google Identity no está disponible. Recarga la app con conexión a internet.');return}
 try{
  const client=api.initTokenClient({client_id:CLOUD_CLIENT,scope:CLOUD_SCOPES,include_granted_scopes:false,callback:async response=>{
   if(attempt!==authSequence)return;
   if(response.error||!response.access_token){finishError('Autorización cancelada o no concedida. Puedes volver a intentar o cambiar la cuenta.');return}
   try{
    if(!api.hasGrantedAllScopes(response,CLOUD_SCOPE_DRIVE,CLOUD_SCOPE_EMAIL))throw Error('No se concedieron los permisos de Drive y correo. Autoriza ambos para respaldar tus datos.');
    const profile=await googleRequest('https://openidconnect.googleapis.com/v1/userinfo',{cache:'no-store',credentials:'omit'},response.access_token);
    if(attempt!==authSequence)return;
    const email=normalizeAccount(profile.email);
    if(!email||profile.email_verified!==true)throw Error('No se pudo verificar la cuenta de Google.');
    if(expected&&email!==expected)throw Error('Google seleccionó una cuenta distinta de la recordada. Pulsa Cambiar cuenta si quieres autorizarla.');
    if(change&&previousHint&&email!==previousHint&&cloudPrefs.sheetId&&!confirm('¿Conectar una cuenta distinta? Se conservará la hoja ya vinculada y solo funcionará si la cuenta nueva tiene permiso. No se eliminarán los datos de esta tablet.')){finishError('Cambio de cuenta cancelado.');return}
    const expires=Date.now()+Math.max(0,Number(response.expires_in||3600)-60)*1000;
    if(!Number.isFinite(expires)||expires<=Date.now())throw Error('Google devolvió una autorización vencida. Intenta otra vez.');
    authSequence++;
    cloudSession={token:response.access_token,email,expires};
    profileAuthSucceeded(requestedProfile,email);
    autoIssue='';autoRetryAt=0;
    cloudEnd(cloudPrefs.sheetId?'Google conectado. Se reanudará la copia automática.':'Google conectado. Pulsa Preparar respaldo automático.');
    if(fromHeader&&!cloudPrefs.sheetId&&!dialog.open)showCloud();
   }catch(e){finishError(e.message||'No se pudo verificar Google.')}
  },error_callback:()=>finishError('No se pudo abrir o se cerró la autorización. Intenta de nuevo o pulsa Cambiar cuenta.')});
  // Called directly by a profile tap (or an explicit reconnect), preserving the user gesture.
  // No background authorization popup and no stored access/refresh token.
  client.requestAccessToken(options);
 }catch(e){finishError('No se pudo iniciar Google. Verifica la configuración del cliente OAuth.')}
}
function disconnectGoogle(){cloudSession=null;cloudPickerKey='';autoIssue='';cloudEnd('Google desconectado. La cuenta queda recordada y tus datos locales se conservaron.')}
function forgetGoogleAccount(){
 if(!confirm('¿Olvidar la cuenta recordada en esta tablet? Se cerrará la conexión, pero se conservarán la hoja vinculada y los registros locales.'))return;
 cloudSession=null;cloudPickerKey='';autoIssue='';rememberProfileAccount(activeProfile,'');rememberCloud({accountEmail:''});cloudEnd('Cuenta olvidada. La próxima vez podrás elegir nuevamente tu cuenta de Google.');
}

function parseSheetID(s){
s=String(s||'').trim();if(validGoogleId(s))return s;
try{const u=new URL(s);if(u.protocol!=='https:'||u.hostname!=='docs.google.com')return '';const m=u.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{8,120})(?:\/|$)/);return m?m[1]:''}catch{return ''}
}
const journalRange=encodeURIComponent("'Historial'!A:E");
const sheetsBase=id=>'https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id);
async function fingerprint(data){const bytes=new TextEncoder().encode(JSON.stringify(data));if(!globalThis.crypto?.subtle)throw Error('La sincronización requiere un navegador HTTPS compatible.');const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));return [...digest].map(b=>b.toString(16).padStart(2,'0')).join('')}
function parseJournal(rows){
if(!Array.isArray(rows)||!rows.length||!JOURNAL_HEADER.every((v,i)=>rows[0][i]===v))throw Error('La hoja no tiene la estructura de Nuestro Hogar LyJ. Selecciona la hoja creada desde esta app.');
let prior='',head=null;const seen=new Set();
for(const r of rows.slice(1)){
if(!r.length||r.every(v=>!v))continue;
const rev=r[1],parent=r[2]||'';
if(typeof rev!=='string'||!rev||seen.has(rev)||parent!==prior)throw Error('Hay revisiones simultáneas o un historial alterado. No se sobrescribió ningún dato. Exporta tu respaldo y revisa la hoja manualmente.');
let payload;
try{payload=upgrade(JSON.parse(r[4]));if(!validate(payload))throw Error()}catch{throw Error('La hoja contiene una revisión inválida. No se modificaron los datos locales.')}
head={revision:rev,data:payload,date:r[0]};seen.add(rev);prior=rev;
}return head
}
async function readJournal(id){const r=await googleRequest(sheetsBase(id)+'/values/'+journalRange+'?valueRenderOption=UNFORMATTED_VALUE');return parseJournal(r.values||[])}
async function appendJournal(id,parent,data){
const payload=JSON.stringify(data);if(payload.length>45000)throw Error('El respaldo supera el límite seguro de una celda. Exporta una copia y reduce registros antes de subir.');
if(!validate(data))throw Error('Los datos locales no son válidos.');
const rev=crypto.randomUUID?crypto.randomUUID():uid();
await googleRequest(sheetsBase(id)+'/values/'+journalRange+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',jsonRequest('POST',{majorDimension:'ROWS',values:[[new Date().toISOString(),rev,parent||'',cloudSession.email,payload]]}));
const head=await readJournal(id);
if(!head||head.revision!==rev)throw Error('Se detectó una actualización concurrente. Conserva tu respaldo y revisa las revisiones antes de continuar.');
rememberCloud({sheetId:id,revision:rev,hash:await fingerprint(data),lastSync:new Date().toISOString()});
}
async function createPrivateSheet(){
if(state.settings.price===0&&!state.payments.length)throw Error('Importa o configura el proyecto antes de crear la hoja privada.');
if(cloudPrefs.sheetId&&!confirm('Ya hay una hoja vinculada. ¿Crear otra hoja privada independiente?'))return 'Operación cancelada.';
const created=await googleRequest('https://sheets.googleapis.com/v4/spreadsheets',jsonRequest('POST',{properties:{title:'Nuestro Hogar LyJ — Datos privados'},sheets:[{properties:{title:'Historial',gridProperties:{rowCount:50,columnCount:5,frozenRowCount:1}}}]}));
const id=created.spreadsheetId;if(!validGoogleId(id))throw Error('Google no devolvió un identificador de hoja.');
rememberCloud({sheetId:id,revision:'',hash:''});
await googleRequest(sheetsBase(id)+'/values/'+encodeURIComponent("'Historial'!A1:E1")+'?valueInputOption=RAW',jsonRequest('PUT',{majorDimension:'ROWS',values:[JOURNAL_HEADER]}));
const snapshot=JSON.parse(JSON.stringify(state));await appendJournal(id,'',snapshot);
return 'Hoja privada creada y datos guardados. La copia automática puede continuar mientras Google esté conectado.';
}
async function linkSheet(id){
if(!validGoogleId(id))throw Error('Introduce un enlace o ID válido de una hoja Google.');
const h=await readJournal(id);if(!h){rememberCloud({sheetId:id,revision:'',hash:''});return 'Hoja vinculada, sin revisiones. Puedes subir los datos locales.'}
const local=await fingerprint(state),remote=await fingerprint(h.data);
rememberCloud({sheetId:id,revision:local===remote?h.revision:'',hash:local===remote?local:''});
return local===remote?'Hoja vinculada. Los datos coinciden.':'Hoja vinculada. Pulsa Recibir cambios para cargar su revisión actual; se evitarán sobrescrituras sin una revisión base.';
}
async function uploadChanges(){
const id=cloudPrefs.sheetId;if(!id)throw Error('Primero vincula o crea una hoja privada.');
const snapshot=JSON.parse(JSON.stringify(state)),hash=await fingerprint(snapshot),h=await readJournal(id);
if(h&&h.revision!==cloudPrefs.revision){
if(await fingerprint(h.data)===hash){rememberCloud({revision:h.revision,hash,lastSync:new Date().toISOString()});return 'Los datos locales y la nube ya coinciden.'}
throw Error('La hoja contiene cambios de otra sesión o aún no se ha recibido una revisión base. Exporta tu respaldo y recibe los cambios antes de subir.');
}
if(!h&&cloudPrefs.revision)throw Error('El historial de la hoja cambió. No se sobrescribieron datos.');
if(h&&hash===cloudPrefs.hash){rememberCloud({lastSync:new Date().toISOString()});return 'No hay cambios locales pendientes.';}
await appendJournal(id,h?.revision||'',snapshot);return 'Cambios guardados en la hoja privada.';
}
async function downloadChanges(){
const id=cloudPrefs.sheetId;if(!id)throw Error('Primero vincula una hoja privada.');
const h=await readJournal(id);if(!h)throw Error('La hoja aún no contiene datos.');
const localHash=await fingerprint(state),remoteHash=await fingerprint(h.data);
if(localHash!==remoteHash&&localHash!==cloudPrefs.hash&&(state.settings.price>0||state.payments.length||state.savings.length)&&!confirm('Hay datos locales distintos o no sincronizados. Recibir esta revisión reemplazará esos registros. Exporta un respaldo primero si deseas conservarlos. ¿Continuar?'))return 'Recepción cancelada; los datos locales se conservaron.';
if(localHash!==remoteHash&&!save(h.data,''))throw Error('No se pudo guardar la revisión recibida.');
rememberCloud({revision:h.revision,hash:remoteHash,lastSync:new Date().toISOString()});return 'Datos recibidos de la hoja privada.';
}
function requireAuth(){if(!cloudConnected())throw Error('Conecta tu cuenta de Google primero.')}
function pickerMode(mode){
requireAuth();if(!cloudPickerKey)throw Error('Introduce la clave restringida de Google Picker en la configuración inferior.');
if(!window.gapi)throw Error('Google Picker no está disponible. Recarga la app con conexión a internet.');
return new Promise((resolve,reject)=>{
const show=()=>{try{
const folder=mode==='folder',view=folder?new google.picker.DocsView(google.picker.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true):new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setMimeTypes('application/vnd.google-apps.spreadsheet');
const picker=new google.picker.PickerBuilder().addView(view).setOAuthToken(cloudSession.token).setDeveloperKey(cloudPickerKey).setAppId(CLOUD_APP).setTitle(folder?'Elegir carpeta de comprobantes':'Elegir hoja privada de Nuestro Hogar LyJ').setCallback(data=>{
if(data.action===google.picker.Action.CANCEL)resolve(null);
else if(data.action===google.picker.Action.PICKED){const id=data.docs?.[0]?.id;if(validGoogleId(id))resolve(id);else reject(Error('No se pudo identificar el archivo seleccionado.'))}
}).build();
picker.setVisible(true);
}catch(e){reject(Error('No se pudo abrir Google Picker. Revisa la clave y su configuración.'))}};
if(cloudPickerReady)show();else gapi.load('picker',{callback:()=>{cloudPickerReady=true;show()},onerror:()=>reject(Error('No se pudo cargar Picker.'))});
})
}
async function createDriveFolder(name,parent){
const meta={name,mimeType:'application/vnd.google-apps.folder'};if(parent)meta.parents=[parent];
const result=await googleRequest('https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',jsonRequest('POST',meta));
if(!validGoogleId(result.id))throw Error('Google no devolvió un identificador de carpeta.');return result.id;
}
async function createFolderTree(){
let drive={...(state.drive||{})};
if(!drive.root){drive.root=await createDriveFolder('Nuestro Hogar LyJ');if(!save({...state,drive:{...drive}},''))throw Error('No se pudo guardar la carpeta creada.')}
for(const [key,name] of CLOUD_FOLDERS){
if(!drive[key]){drive[key]=await createDriveFolder(name,drive.root);if(!save({...state,drive:{...drive}},''))throw Error('No se pudo guardar una subcarpeta creada.')}
}
return 'Carpetas privadas configuradas.';
}
async function selectReceiptFolder(){
const id=await pickerMode('folder');if(!id)return 'Selección cancelada.';
const f=await googleRequest('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+'?fields=id,name,mimeType');
if(f.mimeType!=='application/vnd.google-apps.folder')throw Error('Selecciona una carpeta de Drive.');
save({...state,drive:{...(state.drive||{}),receipts:id}},'');return 'Carpeta de comprobantes vinculada.';
}
async function uploadReceipt(file,paymentName){return uploadPrivateFile(file,paymentName,state.drive?.receipts)}
async function uploadPrivateFile(file,paymentName,parent){
requireAuth();if(!validGoogleId(parent))throw Error('Configura primero la carpeta de comprobantes.');
const allowed={'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
if(!allowed[file.type]||file.size<=0||file.size>5*1024*1024)throw Error('Selecciona un PDF o una imagen válida de máximo 5 MB.');
const name=(String(paymentName||'Comprobante').slice(0,70)+' - '+String(file.name||'archivo').slice(-80)).slice(0,150);
const boundary='hogarlyj_'+Math.random().toString(36).slice(2)+'_'+Date.now();
const meta={name,mimeType:file.type,parents:[parent]};
const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: '+file.type+'\r\n\r\n',file,'\r\n--'+boundary+'--\r\n']);
const r=await googleRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
if(!validGoogleId(r.id))throw Error('No se pudo identificar el archivo devuelto por Drive.');
const url=receiptUrl(r.webViewLink||'')?r.webViewLink:'https://drive.google.com/file/d/'+r.id+'/view';
return {name,url,date:today()};
}
document.addEventListener('click',async e=>{
const b=e.target.closest('button[data-cloud-cmd]');if(!b||cloudBusy)return;
const cmd=b.dataset.cloudCmd;
if(cmd==='signin'){signInGoogle();return}if(cmd==='change-account'){signInGoogle(true);return}if(cmd==='signout'){disconnectGoogle();return}if(cmd==='forget-account'){forgetGoogleAccount();return}
const text=dialog.querySelector('#cloud-sheet-link')?.value;
if(!cloudStart('Realizando operación con Google…'))return;
try{
requireAuth();let msg;
if(cmd==='create-sheet')msg=await createPrivateSheet();
else if(cmd==='use-sheet')msg=await linkSheet(parseSheetID(text));
else if(cmd==='pick-sheet'){const id=await pickerMode('sheet');msg=id?await linkSheet(id):'Selección cancelada.'}
else if(cmd==='setup-auto'){if(!cloudPrefs.sheetId)await createPrivateSheet();await createFolderTree();rememberCloud({auto:true});await uploadChanges();msg='Respaldo automático preparado. Los cambios se guardarán en Google durante la sesión.';}
else if(cmd==='upload')msg=await uploadChanges();
else if(cmd==='download')msg=await downloadChanges();
else if(cmd==='folders')msg=await createFolderTree();
else if(cmd==='pick-folder')msg=await selectReceiptFolder();
else throw Error('Operación no reconocida.');
if(['download','upload','use-sheet','pick-sheet','create-sheet','setup-auto'].includes(cmd)&&!/^Recepción cancelada|^Selección cancelada|^Operación cancelada/.test(msg))autoBlocked=false;autoIssue='';syncDirty=(await fingerprint(state))!==cloudPrefs.hash;cloudEnd(msg);
}catch(e){autoIssue=e.message||'No se pudo completar la operación.';cloudEnd(autoIssue)}
});

// Automatic single-device synchronization with conservative conflict handling.
// The durable local state is always authoritative until a matching base is confirmed.
let syncDirty=true,autoIssue='',autoTimer=null,autoBlocked=false,autoRetryAt=0;
function autoStatusText(){
 if(!cloudPrefs.sheetId)return 'Primero crea o vincula la hoja privada.';
 if(!cloudPrefs.auto)return 'Copia automática desactivada.';
 if(autoIssue)return autoIssue;
 if(!cloudConnected())return 'Conecta Google para respaldar los cambios pendientes.';
 if(syncDirty)return 'Cambios por sincronizar.';
 return cloudPrefs.lastSync?'Última comprobación: '+new Date(cloudPrefs.lastSync).toLocaleString('es-CO'):'Lista para sincronizar.';
}
function markCloudDirty(){syncDirty=true;updateCloudHeader();scheduleAutoSync(1500)}
function scheduleAutoSync(delay=1500){if(autoTimer)clearTimeout(autoTimer);if(!cloudPrefs.auto||!cloudPrefs.sheetId)return;autoTimer=setTimeout(()=>{autoTimer=null;runAutoSync()},delay)}
async function runAutoSync(){
 if(!cloudPrefs.auto||!cloudPrefs.sheetId||!cloudConnected()||cloudBusy||autoBlocked||Date.now()<autoRetryAt||!navigator.onLine||document.visibilityState==='hidden'||deviceLocked||profileGateOpen||dialog.open){updateCloudHeader();return}
 cloudBusy=true;updateCloudHeader();
 try{
  const id=cloudPrefs.sheetId,base=cloudPrefs.revision,baseHash=cloudPrefs.hash,snapshot=JSON.parse(JSON.stringify(state)),hash=await fingerprint(snapshot),h=await readJournal(id);
  const remoteHash=h?await fingerprint(h.data):'';
  // If an edit happened while checking, never download over it. An upload may use the captured state, then the next pass sends the newer state.
  const nowHash=await fingerprint(state);
  if(h&&remoteHash===hash){rememberCloud({revision:h.revision,hash,lastSync:new Date().toISOString()})}
  else if(h&&h.revision!==base){
   if(base&&hash===baseHash&&nowHash===hash&&!dialog.open&&!deviceLocked){
    if(!save(h.data,''))throw Error('No se pudo guardar la revisión recibida.');
    rememberCloud({revision:h.revision,hash:remoteHash,lastSync:new Date().toISOString()});
   }else {autoBlocked=true;throw Error('Conflicto de revisiones: se conservaron tus datos locales. Revisa Nube y exporta un respaldo antes de recibir cambios.')}
  }else if(!h&&base){autoBlocked=true;throw Error('El historial de la hoja cambió. No se sobrescribieron datos. Revisa Nube.')}
  else if(!h||hash!==baseHash){await appendJournal(id,h?.revision||'',snapshot)}
  else rememberCloud({lastSync:new Date().toISOString()});
  syncDirty=(await fingerprint(state))!==cloudPrefs.hash;autoIssue='';autoRetryAt=0;
 }catch(e){autoIssue=e.message||'No se pudo sincronizar.';syncDirty=true;autoRetryAt=Date.now()+30000;if(/revisiones simultáneas|historial alterado|actualización concurrente|límite seguro/.test(autoIssue))autoBlocked=true}
 finally{cloudBusy=false;refreshCloud();if(syncDirty&&!autoIssue)scheduleAutoSync(1500);if(typeof maybeReloadUpdate==='function')maybeReloadUpdate()}
}
function bootAutoSync(){
 // Do not recover tokens from localStorage. A fresh Google authorization is required when a session expires.
 setInterval(()=>{updateCloudHeader();if(!cloudConnected())return;runAutoSync()},45000);
 window.addEventListener('online',()=>{autoRetryAt=0;scheduleAutoSync(300)});
 window.addEventListener('offline',updateCloudHeader);
 scheduleAutoSync(300);
}
