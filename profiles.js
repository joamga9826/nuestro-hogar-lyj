'use strict';
// Local household profile labels, not separate authorization or local-data boundaries.
const PROFILE_KEY='hogar-lyj-profiles-v1';
const PROFILE_NAMES={J:'Joam',L:'Leidy'};
let profileAccounts=(()=>{try{const r=JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}');return {J:normalizeAccount(r.J),L:normalizeAccount(r.L)}}catch{return {J:'',L:''}}})();
let activeProfile='',pendingProfile='',profileGateOpen=true,profileStatus='',profileOfflineMode=false;
function profileHint(id){
 if(!PROFILE_NAMES[id])return cloudPrefs.accountEmail;
 return profileAccounts[id]||(!profileAccounts.J&&!profileAccounts.L?cloudPrefs.accountEmail:'');
}
function currentAccountHint(){return profileHint(activeProfile||pendingProfile)}
function rememberProfileAccount(id,email){
 if(!PROFILE_NAMES[id])return;
 profileAccounts={...profileAccounts,[id]:normalizeAccount(email)};
 try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profileAccounts))}catch{notify('No se pudo recordar la cuenta de este perfil.')}
}
function renderProfileGate(){
 const gate=document.getElementById('profile-gate');
 if(!gate)return;
 gate.hidden=!profileGateOpen;
 document.body.classList.toggle('profile-locked',profileGateOpen);
 for(const id of ['app-header','app-shell','mobile-nav']){const el=document.getElementById(id);if(el)el.inert=profileGateOpen}
 document.getElementById('active-profile-button').textContent=activeProfile?PROFILE_NAMES[activeProfile]:'Perfil';
 for(const id of Object.keys(PROFILE_NAMES)){
  const button=document.getElementById('profile-'+id);
  button.disabled=cloudBusy;
  button.classList.toggle('selected',pendingProfile===id);
  const hint=profileHint(id);
  document.getElementById('profile-'+id+'-detail').textContent=profileOfflineMode?'Entrar sin sincronizar':hint?'Entrar con Google':'Conectar cuenta de Google';
 }
 const status=document.getElementById('profile-status');
 status.textContent=cloudBusy?'Conectando con Google…':profileStatus||(profileOfflineMode?'Elige un perfil para usar los datos de esta tablet.':navigator.onLine?'Elige tu perfil para conectar y entrar.':'Sin internet. Elige tu perfil para entrar sin sincronizar.');
 const fallback=document.getElementById('profile-fallback');
 fallback.hidden=!pendingProfile||cloudBusy||!profileStatus||profileOfflineMode;
 document.getElementById('profile-local-toggle').textContent=profileOfflineMode?'Volver a conectar con Google':'Usar sin sincronizar';
 document.getElementById('profile-local-toggle').disabled=cloudBusy;
}
function enterProfile(id,online){
 if(!PROFILE_NAMES[id])return;
 activeProfile=id;pendingProfile='';profileGateOpen=false;profileStatus='';profileOfflineMode=false;
 if(!online)cloudSession=null;
 renderProfileGate();updateCloudHeader();document.getElementById('active-profile-button').focus();
 if(online)scheduleAutoSync(300);
 else notify('Entraste sin sincronizar. Tus cambios se guardan en esta tablet.');
}
function chooseProfile(id,change=false){
 if(!profileGateOpen||cloudBusy||deviceLocked||!PROFILE_NAMES[id])return;
 pendingProfile=id;profileStatus='';
 if(profileOfflineMode||!navigator.onLine){enterProfile(id,false);return}
 renderProfileGate();
 signInGoogle(change,false,id);
}
function profileAuthFailed(message,id){
 if(profileGateOpen&&id===pendingProfile){profileStatus=message;renderProfileGate()}
}
function profileAuthSucceeded(id,email){
 if(!PROFILE_NAMES[id])return;
 rememberProfileAccount(id,email);
 if(profileGateOpen&&id===pendingProfile)enterProfile(id,true);
 else renderProfileGate();
}
function switchHouseholdProfile(){
 if(profileGateOpen||deviceLocked||cloudBusy||dialog.open){notify('Termina la operación actual antes de cambiar de perfil.');return}
 cloudSession=null;cloudPickerKey='';authSequence++;activeProfile='';pendingProfile='';profileStatus='';profileOfflineMode=false;profileGateOpen=true;
 renderProfileGate();updateCloudHeader();document.getElementById('profile-J').focus();
}
function bootProfiles(){
 document.getElementById('profile-J').addEventListener('click',()=>chooseProfile('J'));
 document.getElementById('profile-L').addEventListener('click',()=>chooseProfile('L'));
 document.getElementById('active-profile-button').addEventListener('click',switchHouseholdProfile);
 document.getElementById('profile-change-account').addEventListener('click',()=>chooseProfile(pendingProfile,true));
 document.getElementById('profile-continue-local').addEventListener('click',()=>{if(profileGateOpen&&!cloudBusy&&pendingProfile)enterProfile(pendingProfile,false)});
 document.getElementById('profile-local-toggle').addEventListener('click',()=>{if(!cloudBusy){profileOfflineMode=!profileOfflineMode;profileStatus='';pendingProfile='';renderProfileGate()}});
 window.addEventListener('online',()=>{if(profileGateOpen)renderProfileGate()});
 window.addEventListener('offline',()=>{if(profileGateOpen)renderProfileGate()});
 renderProfileGate();
}
