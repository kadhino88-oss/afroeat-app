'use strict';
const normalizeWorkspaceRole = value => {
 const r=String(value||'').trim().toLowerCase();
 if(['client','customer'].includes(r))return 'client';
 if(['restaurant','resto','restaurateur','partner_restaurant'].includes(r))return 'restaurant';
 if(['livreur','driver','delivery','courier'].includes(r))return 'livreur';
 if(['admin','administrator','ops','superadmin','super-admin'].includes(r))return 'admin';
 return null;
};
const workspaceRole = ({isAuthenticated,user,role}={}) =>
 isAuthenticated===true ? (user?._id ? normalizeWorkspaceRole(user.role||role) || 'invalid' : 'invalid') : 'guest';
const dashboardPath = (r,status='') => {
 const role=normalizeWorkspaceRole(r);
 const active=['active','approved','validated','enabled','completed'].includes(String(status||'').toLowerCase());
 if(role==='restaurant'||role==='livreur'){
   return active ? (role==='restaurant'?'/restaurant/RestaurantDashboard':'/livraison') : '/auth/pending-approval';
 }
 if(role==='admin')return '/admin';
 // A role guard must enter the explicit client screen, not the ambiguous /(tabs) index on Web.
 if(role==='client')return '/explore';
 return '/auth/role';
};
const isConsumer = r => r==='client'||r==='guest';
const canShowPartnerAcquisition = auth => auth?.loading!==true && workspaceRole(auth)==='guest';
const NAV = Object.freeze({
 guest:[['home','nav.home','/','home-outline'],['explore','nav.explore','/(tabs)/explore','compass-outline'],['cart','nav.cart','/cart','bag-handle-outline'],['profile','nav.profile','/(tabs)/profile','person-outline']],
 client:[['home','nav.home','/','home-outline'],['explore','nav.explore','/(tabs)/explore','compass-outline'],['orders','nav.orders','/(tabs)/orders','receipt-outline'],['cart','nav.cart','/cart','bag-handle-outline'],['profile','nav.profile','/(tabs)/profile','person-outline']],
 restaurant:[['dashboard','nav.dashboard','/restaurant/RestaurantDashboard','speedometer-outline'],['orders','nav.orders','/restaurant/restaurant-orders','receipt-outline'],['menu','nav.menu','/restaurant/MenuScreen','restaurant-outline'],['profile','nav.profile','/restaurant/restaurant-profile','person-outline']],
 livreur:[['missions','nav.missions','/livraison','bicycle-outline'],['history','nav.history','/livraison/history','time-outline'],['profile','nav.profile','/livraison/profile','person-outline']],
 admin:[['dashboard','nav.dashboard','/admin','speedometer-outline'],['orders','nav.orders','/admin/orders','receipt-outline'],['partners','nav.partners','/admin/partner-applications','people-outline'],['profile','nav.profile','/account/info','person-outline']],
});
const linksForWorkspace = role => (NAV[role]||[]).map(([key,labelKey,href,icon])=>({key,labelKey,href,icon}));
const canonicalPath = p=>String(p||'/').replace('/(tabs)','')||'/';
const isMobileRoot = (role,pathname) => linksForWorkspace(role).some(l=>canonicalPath(l.href)===canonicalPath(pathname)) ||
 (role==='livreur' && pathname==='/livraison/orders');
const accountRedirect = (auth,{guestAllowed=true}={}) => {
 if(auth?.loading)return null;
 const r=workspaceRole(auth);
 if(r==='guest')return guestAllowed?null:'/auth/login?role=client';
 if(r==='client')return null;
 return dashboardPath(r,auth?.accountStatus||auth?.user?.accountStatus);
};
const acquisitionRedirect = auth => {
 if(auth?.loading)return null;
 const r=workspaceRole(auth);
 return r==='guest'?null:dashboardPath(r,auth?.accountStatus||auth?.user?.accountStatus);
};
module.exports={normalizeWorkspaceRole,workspaceRole,dashboardPath,isConsumer,canShowPartnerAcquisition,linksForWorkspace,isMobileRoot,canonicalPath,accountRedirect,acquisitionRedirect};
