'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),React=require('react'),babel=require('@babel/core');
const src=fs.readFileSync('app/(tabs)/explore.js','utf8');
const extract=()=>{
 const start=src.indexOf('  const quickFiltersList = useMemo');
 const end=src.indexOf('  const renderHeader',start);
 assert.ok(start>=0&&end>start);
 const section=src.slice(start,end);
 const code=babel.transformSync(section+'\nreturn quickFiltersList;', {babelrc:false,configFile:false,plugins:['@babel/plugin-transform-react-jsx'],parserOpts:{allowReturnOutsideFunction:true}}).code;
 const listStart=src.indexOf('<FlatList\n      data={FILTERS}',start);
 assert.ok(listStart>=0);
 const listEnd=src.indexOf('\n    />',listStart)+7;
 const original=babel.transformSync('return ('+src.slice(listStart,listEnd)+');',{babelrc:false,configFile:false,plugins:['@babel/plugin-transform-react-jsx'],parserOpts:{allowReturnOutsideFunction:true}}).code;
 const bindings= ['React','useMemo','FlatList','Pressable','Text','FILTERS','FILTER_SLUG_BY_LABEL','styles','activeFilter','setActiveFilter','t','IS_WEB'];
 return {optimized:new Function(...bindings,code), original:new Function(...bindings,original)};
};
test('5 radius/status renders preserve identical filter-list element and its RN FlatList props; filter and locale invalidate correctly',()=>{
 const {optimized,original}=extract();
 const filters=['Tous','Ivoirienne','Sénégalaise'];const slugs={Tous:'all',Ivoirienne:'iv',Sénégalaise:'sn'};
 const style={},t=(key,fallback)=>typeof fallback==='string'?fallback:key;let selected='';
 const setActiveFilter=v=>{selected=v};
 // Hook dependency semantics fixture, not a device FPS test.
 let previousDeps, cached;
 const useMemo=(factory,deps)=>{if(!previousDeps||deps.some((dep,i)=>!Object.is(dep,previousDeps[i]))){cached=factory();previousDeps=deps;}return cached};
 function render(fn,filter='Tous',translate=t){return fn(React,useMemo,'FlatList','Pressable','Text',filters,slugs,style,filter,setActiveFilter,translate,true)}
 const before=render(original),after=render(optimized);let oldPropsChanges=0,newPropsChanges=0;
 for(let i=0;i<5;i++){const old=render(original),cur=render(optimized);if(old.props.renderItem!==before.props.renderItem||old.props.keyExtractor!==before.props.keyExtractor)oldPropsChanges++;if(cur!==after)newPropsChanges++;}
 assert.equal(oldPropsChanges,5);assert.equal(newPropsChanges,0);
 const selectedList=render(optimized,'Ivoirienne');assert.notEqual(selectedList,after);
 const selectedItem=selectedList.props.renderItem({item:'Ivoirienne'});assert.equal(selectedItem.props.accessibilityRole,'button');selectedItem.props.onPress();assert.equal(selected,'Ivoirienne');
 assert.notEqual(render(optimized,'Ivoirienne',()=> 'en'),selectedList);
 assert.match(src,/\{quickFiltersList\}/);assert.match(src,/publicPlacesProblem,\s*quickFiltersList,/);
 console.log('five radius/status re-render opportunities: baseline changed FlatList function props 5/5, candidate identical element 5/5');
});
