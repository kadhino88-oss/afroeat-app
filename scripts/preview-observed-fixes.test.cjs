'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const workspace=require('../services/roleWorkspace.cjs'),revenue=require('../services/restaurantPaidTotals.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const fixture=(extra={})=>({status:'En attente',paymentStatus:'Non payé',currency:'EUR',totalPrice:15,...extra});
test('observed client cross-role direct route returns explicit explorer, not ambiguous tabs root',()=>{
 assert.equal(workspace.dashboardPath('client','active'),'/explore');
 assert.equal(workspace.acquisitionRedirect({isAuthenticated:true,user:{_id:'fixture',role:'client'}}),'/explore');
 for(const f of ['app/admin/_layout.js','app/livraison/_layout.js','app/restaurant/_layout.js','app/restaurant/RestaurantDashboard.js']){
  assert.match(read(f),/roleWorkspace\.dashboardPath\(currentRole/);assert.doesNotMatch(read(f),/href="\/\(tabs\)(\/index)?"/);
 }
});
test('dashboard paid order total reproduces real observed unpaid 15 EUR fixture as zero',()=>{
 const summary=revenue.sumPaidOrderTotals([fixture()]);
 assert.deepEqual(summary,{totals:[],unverifiedCount:0});
 assert.match(revenue.formatPaidOrderTotals(summary,'EUR','en-US'),/€0\.00/);
 assert.match(read('app/restaurant/RestaurantDashboard.js'),/paidTotals\.sumPaidOrderTotals\(orders\)/);
});
test('only explicit paid non-cancelled amounts, currencies separated and no mixed sums',()=>{
 const summary=revenue.sumPaidOrderTotals([
  fixture({paymentStatus:'Payé',status:'Confirmée',totalPrice:5.5}),
  fixture({paymentStatus:'Payé',status:'Livrée',totalPrice:9.5}),
  fixture({paymentStatus:'Payé',status:'Livrée',currency:'CHF',totalPrice:24}),
  fixture({paymentStatus:'Payé',status:'Annulée',totalPrice:200}),
  fixture({paymentStatus:'Remboursé',status:'Livrée',totalPrice:300}),
  fixture({paymentStatus:'Non payé',totalPrice:400}),
  fixture({paymentStatus:'paid',totalPrice:500}),
 ]);
 assert.deepEqual(summary,{totals:[{currency:'CHF',total:24},{currency:'EUR',total:15}],unverifiedCount:0});
 const text=revenue.formatPaidOrderTotals(summary,'EUR','en-US');assert.match(text,/CHF/);assert.match(text,/€15\.00/);assert.doesNotMatch(text,/39\.00/);
});
test('missing paid currency/status/amount is incomplete rather than guessed as zero euros',()=>{
 const result=revenue.sumPaidOrderTotals([
  fixture({paymentStatus:'Payé',currency:''}),fixture({paymentStatus:'Payé',status:'other'}),
  fixture({paymentStatus:'Payé',totalPrice:null}),fixture({paymentStatus:'Payé',totalPrice:true}),
 ]);
 assert.deepEqual(result,{totals:[],unverifiedCount:4});
 assert.equal(revenue.formatPaidOrderTotals(result,'EUR','fr'),'—');
 assert.equal(revenue.formatPaidOrderTotals({totals:[],unverifiedCount:0},'','fr'),'—');
});
