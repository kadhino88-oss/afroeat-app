'use strict';
const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs');
const h=fs.readFileSync('components/HomeHeader.js','utf8'); const e=fs.readFileSync('app/(tabs)/explore.js','utf8');
test('entête natif étroit et texte agrandi : actions sur une rangée séparée',()=>{
  assert.match(h,/Platform\.OS !== 'web' && \(width < 440 \|\| fontScale > 1\.2\)/);
  assert.match(h,/brandRowCompact:\s*\{\s*flexDirection: 'column'/);
  assert.match(h,/brandLeftCompact:\s*\{\s*flex: 0/);
  assert.match(h,/actionsRowCompact/);
  assert.match(h,/iconBtn:\s*\{\s*width: 44,\s*height: 44/);
});
test('Explore supprime le doublon de salutation et garde le champ monté durant la frappe',()=>{
  assert.match(e,/<HomeHeader[\s\S]*?showGreeting=\{false\}/);
  assert.match(e,/ListHeaderComponent=\{renderHeader\(\)\}/);
  assert.doesNotMatch(e,/ListHeaderComponent=\{renderHeader\}/);
  assert.match(e,/value=\{query\}[\s\S]*?onChangeText=\{setQuery\}/);
});
