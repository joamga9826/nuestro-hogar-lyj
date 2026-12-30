'use strict';
// Local household profile labels, not separate authorization or local-data boundaries.
const PROFILE_KEY='hogar-lyj-profiles-v1';
const PROFILE_NAMES={J:'Leidy y Joam'};
// Prioritize the original J account, never silently substitute the retired L account.
const savedProfileAccounts=(()=>{try{return JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}')||{}}catch{return {}}})();
let profileAccounts={J:normalizeAccount(savedProfileAccounts.J)};
let retiredProfileWasConfigured=!!normalizeAccount(savedProfileAccounts.L);
let activeProfile='',pendingProfile='',profileGateOpen=true,profileStatus='',profileOfflineMode=false,pendingProfileEntry=null;
function profileHint(id){
 if(!PROFILE_NAMES[id])return cloudPrefs.accountEmail;
 return profileAccounts[id]||(!profileAccounts.J&&!retiredProfileWasConfigured?cloudPrefs.accountEmail:'');
}
function currentAccountHint(){return profileHint(activeProfile||pendingProfile)}
function rememberProfileAccount(id,email){
 if(!PROFILE_NAMES[id])return;
 profileAccounts={J:normalizeAccount(email)};retiredProfileWasConfigured=false;
 try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profileAccounts))}catch{notify('No se pudo recordar la cuenta de este perfil.')}
}
function renderProfileGate(){
 const gate=document.getElementById('profile-gate');
 if(!gate)return;
 gate.hidden=!profileGateOpen;
 document.body.classList.toggle('profile-locked',profileGateOpen);
 for(const id of ['app-header','app-shell','mobile-nav']){const el=document.getElementById(id);if(el)el.inert=profileGateOpen}
 document.getElementById('active-profile-button').textContent='Cerrar sesión';
 for(const id of Object.keys(PROFILE_NAMES)){
  const button=document.getElementById('profile-'+id);
  button.disabled=cloudBusy||!!pendingProfileEntry;
  button.classList.toggle('selected',pendingProfile===id);
  const hint=profileHint(id);
  document.getElementById('profile-'+id+'-detail').textContent=profileOfflineMode?'Entrar sin sincronizar':hint?'Entrar con Google':'Conectar cuenta de Google';
 }
 const status=document.getElementById('profile-status');
 status.textContent=pendingProfileEntry?'Introduce el PIN de la tablet para continuar.':cloudBusy?'Conectando con Google…':profileStatus||(profileOfflineMode?'Elige un perfil para usar los datos de esta tablet.':navigator.onLine?'Elige tu perfil para conectar y entrar.':'Sin internet. Elige tu perfil para entrar sin sincronizar.');
 const fallback=document.getElementById('profile-fallback');
 fallback.hidden=!pendingProfile||cloudBusy||!!pendingProfileEntry||!profileStatus||profileOfflineMode;
 document.getElementById('profile-local-toggle').textContent=profileOfflineMode?'Volver a conectar con Google':'Usar sin sincronizar';
 document.getElementById('profile-local-toggle').disabled=cloudBusy||!!pendingProfileEntry;
}
// Google is initiated by the profile tap; do not expose the dashboard or sync until
// the existing local PIN is verified. The offline path must pass the same PIN.
function requestProfileEntry(id,online,email=''){
 if(!PROFILE_NAMES[id]||!profileGateOpen||pendingProfileEntry)return;
 if(pinRecord){
  pendingProfileEntry={id,online,email};
  renderProfileGate();
  lockDevice();
  return;
 }
 completeProfileEntry(id,online,email);
}
function completeProfileEntry(id,online,email=''){
 if(!PROFILE_NAMES[id]||!profileGateOpen||deviceLocked)return;
 const connected=online&&cloudConnected();
 if(online&&email){rememberProfileAccount(id,email);rememberCloud({accountEmail:email})}
 activeProfile=id;pendingProfile='';pendingProfileEntry=null;profileGateOpen=false;profileStatus='';profileOfflineMode=false;
 if(!connected)cloudSession=null;
 lastActivity=Date.now();
 renderProfileGate();updateCloudHeader();document.getElementById('active-profile-button').focus();
 if(connected)scheduleAutoSync(300);
 else notify('Entraste sin sincronizar. Tus cambios se guardan en esta tablet.');
}
function finishProfileUnlock(){
 const entry=pendingProfileEntry;
 if(!entry)return false;
 pendingProfileEntry=null;
 completeProfileEntry(entry.id,entry.online,entry.email);
 return true;
}
function chooseProfile(id,change=false){
 if(!profileGateOpen||cloudBusy||deviceLocked||pendingProfileEntry||!PROFILE_NAMES[id])return;
 pendingProfile=id;profileStatus='';
 if(profileOfflineMode||!navigator.onLine){requestProfileEntry(id,false);return}
 renderProfileGate();
 signInGoogle(change,false,id);
}
function profileAuthFailed(message,id){
 if(profileGateOpen&&id===pendingProfile){profileStatus=message;renderProfileGate()}
}
function profileAuthSucceeded(id,email){
 if(!PROFILE_NAMES[id])return;
 if(profileGateOpen&&id===pendingProfile){
  // Defer storing the verified account as well as access to the dashboard until PIN.
  requestProfileEntry(id,true,email);
 }else if(!profileGateOpen&&id===activeProfile&&!deviceLocked){
  rememberProfileAccount(id,email);rememberCloud({accountEmail:email});
  renderProfileGate();
 }
}
function switchHouseholdProfile(){
 if(profileGateOpen||deviceLocked||cloudBusy||dialog.open){notify('Espera a que termine la operación actual para cerrar sesión.');return}
 cloudSession=null;cloudPickerKey='';authSequence++;activeProfile='';pendingProfile='';pendingProfileEntry=null;profileStatus='';profileOfflineMode=false;profileGateOpen=true;
 page='home';render();renderProfileGate();updateCloudHeader();window.scrollTo(0,0);document.getElementById('profile-J').focus();
}
function bootProfiles(){
 document.getElementById('profile-J').addEventListener('click',()=>chooseProfile('J'));
 document.getElementById('active-profile-button').addEventListener('click',switchHouseholdProfile);
 document.getElementById('profile-change-account').addEventListener('click',()=>chooseProfile(pendingProfile,true));
 document.getElementById('profile-continue-local').addEventListener('click',()=>{if(profileGateOpen&&!cloudBusy&&pendingProfile)requestProfileEntry(pendingProfile,false)});
 document.getElementById('profile-local-toggle').addEventListener('click',()=>{if(!cloudBusy&&!pendingProfileEntry&&!deviceLocked){profileOfflineMode=!profileOfflineMode;profileStatus='';pendingProfile='';renderProfileGate()}});
 window.addEventListener('online',()=>{if(profileGateOpen)renderProfileGate()});
 window.addEventListener('offline',()=>{if(profileGateOpen)renderProfileGate()});
 renderProfileGate();
}
