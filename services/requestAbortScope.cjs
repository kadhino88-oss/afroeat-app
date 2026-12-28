'use strict';
const makeAbortError=()=>Object.assign(new Error('Requête annulée.'),{name:'AbortError',code:'REQUEST_CANCELLED'});
const throwIfCancelled=signal=>{if(signal?.aborted)throw makeAbortError();};
// Compatible with iOS browsers that do not expose AbortSignal.any/timeout.
function createAbortScope(timeoutMs,externalSignal){
 throwIfCancelled(externalSignal);
 const controller=new AbortController();let timedOut=false;
 const onCancel=()=>controller.abort();
 externalSignal?.addEventListener('abort',onCancel,{once:true});
 if(externalSignal?.aborted)onCancel();
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
 return {signal:controller.signal,wasTimedOut:()=>timedOut,clear:()=>{clearTimeout(timer);externalSignal?.removeEventListener('abort',onCancel);}};
}
module.exports={createAbortScope,makeAbortError,throwIfCancelled};
