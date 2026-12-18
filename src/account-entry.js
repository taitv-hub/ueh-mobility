import {requireLocalProfile} from './account-gate.js';

// The published site has no official sign-in; this gate manages browser-local profiles.
const entry=document.querySelector('script[data-account-entry]')?.dataset.accountEntry;
if(requireLocalProfile()){
  if(entry==='start')await import('./start.js?v=20261218-account');
  if(entry==='app')await import('./app.js?v=20261218-account');
}
