'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {expo}=require('../app.json');
const resolve=require('../app.config.js');
test('AfroEat exclut NFC et la superposition sans toucher à la localisation au premier plan',()=>{
 const android=resolve({config:expo}).android;
 assert.ok(android.blockedPermissions.includes('android.permission.NFC'));
 assert.ok(android.blockedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'));
 assert.ok(!android.permissions.some(p=>android.blockedPermissions.includes(p)));
 assert.deepEqual(android.permissions.sort(),['android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION']);
});
test('la caméra, le micro et la localisation en arrière-plan ne sont pas activés par la configuration',()=>{
 const plugins=new Map(expo.plugins);
 const pick=plugins.get('expo-image-picker');
 const loc=plugins.get('expo-location');
 assert.equal(pick.cameraPermission,false);
 assert.equal(pick.microphonePermission,false);
 assert.equal(loc.isAndroidBackgroundLocationEnabled,false);
 assert.equal(loc.isIosBackgroundLocationEnabled,false);
 assert.equal(loc.isAndroidForegroundServiceEnabled,false);
});
