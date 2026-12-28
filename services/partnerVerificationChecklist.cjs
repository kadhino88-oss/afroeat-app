'use strict';
// Informative checklist, never an approval decision or upload permission.
// The server's getRequiredKinds remains authoritative for stored documents.
function getPartnerVerificationChecklist(role) {
  if(role==='restaurant') return {overview:'verification.checklist.restaurant',conditional:['verification.checklist.ownership','verification.checklist.address','verification.checklist.insurance']};
  if(role==='livreur') return {overview:'verification.checklist.driver',conditional:['verification.checklist.address','verification.checklist.independent','verification.checklist.vehicle','verification.checklist.insurance']};
  return null;
}
module.exports={getPartnerVerificationChecklist};
