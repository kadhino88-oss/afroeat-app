'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { Text } = require('react-native-web');
const babel = require('@babel/core');
const source = fs.readFileSync(path.join(__dirname, '../app/restaurant/[id].js'), 'utf8');
const note = source.match(/\{(filteredMenu\.some\(item => item\?\.imageIsIllustration === true\) \? \([\s\S]*?<\/Text>\s*\) : null)\}/g);
assert.equal(note?.length, 1, 'exactly one menu-wide notice');
const expression = note[0].slice(1,-1);
const compiled = babel.transformSync('return (' + expression + ');', {
  configFile:false, babelrc:false, parserOpts:{allowReturnOutsideFunction:true},
  plugins:['@babel/plugin-transform-react-jsx'],
}).code;
const render = new Function('React','Text','filteredMenu','t','styles',compiled);
const locales = Object.fromEntries(['fr','en','de','es','it','zh'].map(lang=>[lang,require('../i18n/locales/'+lang+'.json').menu]));
const styleSource = source.match(/menuIllustrationNotice: (\{[\s\S]*?\}),/)[1];
const styles={menuIllustrationNotice:new Function('return ('+styleSource+');')()};
const html=(items,lang='fr')=>renderToStaticMarkup(render(React,Text,items,key=>locales[lang][key.split('.')[1]],styles));
test('actual header JSX renders one visible notice only for illustrated items',()=>{
  const warning=locales.fr.illustrationNotice;
  assert.equal(html([]),'');
  assert.equal(html([null,{}, {imageIsIllustration:false}, {imageIsIllustration:'true'}]),'');
  const illustrated=html([{imageIsIllustration:true},{imageIsIllustration:true},{imageIsIllustration:false}]);
  assert.equal(illustrated.split(warning).length-1,1);
  assert.match(illustrated,/font-size:12px/);
  assert.match(illustrated,/color:rgba\(71,86,71,1\.00\)/);
});
test('all six locale notices render and card photos contain no overlay',()=>{
  for (const lang of Object.keys(locales)) {
    assert.ok(locales[lang].illustrationNotice.length>0);
    assert.ok(html([{imageIsIllustration:true}],lang).includes(locales[lang].illustrationNotice));
    assert.ok(locales[lang].illustrationPhoto.length>0);
  }
  assert.doesNotMatch(source,/illustrationLabel|menu\.illustrationPhoto/);
  const title=source.indexOf("t('restaurant.menu')");
  const header=source.indexOf('ListHeaderComponent=');
  const notice=source.indexOf("t('menu.illustrationNotice')");
  const search=source.indexOf('style={styles.menuSearchBox}');
  assert.ok(header<title && title<notice && notice<search);
});
