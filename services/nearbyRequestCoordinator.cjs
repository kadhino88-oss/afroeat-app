'use strict';
const RADIUS_SETTLE_MS=220;
// One pending or active generation. Replacing a radius cancels the timer and
// transport immediately; only the settled last selection invokes a search.
function createNearbyRequestCoordinator({delayMs=RADIUS_SETTLE_MS,setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  let entry=null;
  const cancel=()=>{
    if(!entry)return;
    const prior=entry;entry=null;
    if(prior.timer!==null)clearTimer(prior.timer);
    prior.controller.abort();prior.resolve(false);
  };
  const schedule=(task,{immediate=false}={})=>{
    cancel();
    return new Promise(resolve=>{
      const active={controller:new AbortController(),timer:null,resolve};entry=active;
      const isCurrent=()=>entry===active&&!active.controller.signal.aborted;
      const launch=async()=>{
        active.timer=null;if(!isCurrent())return;
        try{await task({signal:active.controller.signal,isCurrent});}
        catch(error){if(isCurrent()) {entry=null;resolve(false);}return;}
        if(isCurrent()){entry=null;resolve(true);}
      };
      if(immediate)void launch();else active.timer=setTimer(launch,delayMs);
    });
  };
  return {schedule,cancel};
}
// Share a recently resolved coordinate only for radius adjustments. Normal
// refresh/location permission changes request a fresh location. Never use a
// cached location after its TTL; simultaneous callers share one request.
function createNearbyCoordinateCache(resolve,{ttlMs=30000,now=Date.now}={}){
 let pending=null,cached=null;
 return async (reuseRecent=false)=>{
  if(reuseRecent&&cached&&now()-cached.time<ttlMs)return cached.value;
  if(!pending){pending=Promise.resolve().then(resolve).then(value=>{cached={value,time:now()};return value;}).finally(()=>{pending=null;});}
  return pending;
 };
}
module.exports={RADIUS_SETTLE_MS,createNearbyRequestCoordinator,createNearbyCoordinateCache};
