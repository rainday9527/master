// 执行真实 Main 方法；节点桩和字体几何估算不代替渲染/真机验收。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('D:/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript/lib/typescript.js');
class Color { constructor(...v) { this.v = v; } fromHEX(s) { this.hex=s; return this; } }
class Label {}
Label.HorizontalAlign = { LEFT: 0 }; Label.Overflow = { SHRINK: 1 };
class Sprite {} Sprite.SizeMode = { CUSTOM: 0 };
class Graphics { constructor(){this.ops=[];} clear(){this.ops=[];} moveTo(x,y){this.ops.push(['move',x,y]);} lineTo(x,y){this.ops.push(['line',x,y]);} ellipse() {} stroke() {} fill() {} roundRect() {} circle(x,y,r){this.ops.push(['circle',x,y,r,this.fillColor]);} }
class UITransform {}
class UIOpacity {}
class Vec3 { constructor(x,y,z) { Object.assign(this,{x,y,z}); } }
function node(name='',x=0,y=0,w=0,h=0) {
 const n={name,position:{x,y},w,h,active:true,children:[],components:new Map(),scale:{x:1,y:1},
 setPosition(x,y){this.position={x,y};},setScale(x,y){this.scale={x,y};},setRotationFromEuler(x,y,z){this.angle=z;},
 setSiblingIndex(){},on(event,fn){this.events ||= {};this.events[event]=fn;},off(){},destroy(){this.dead=true;},getChildByName(name){return this.children.find(n=>n.name===name);},
 addComponent(C){const c=new C();c.node=this;this.components.set(C,c);return c;},
 getComponent(C){if(C===UITransform)return {setContentSize:(w,h)=>Object.assign(this,{w,h})};return this.components.get(C);}};return n;
}
const cache = new Map();
function load(name) {
 if(cache.has(name))return cache.get(name); const exports={};cache.set(name,exports);
 const out=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../assets/scripts',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,experimentalDecorators:true},reportDiagnostics:true});
 assert.equal(out.diagnostics.length,0,name+' 转译');
 vm.runInNewContext(out.outputText,{exports,console,Date,Math,setTimeout,clearTimeout,require:id=>id==='cc/env'?{DEBUG:false}:id==='cc'?{
 _decorator:{ccclass:()=>C=>C},Component:class{},Node:{EventType:{TOUCH_END:'end'}},Color,Label,Sprite,Graphics,UITransform,UIOpacity,Vec3,
 isValid:n=>!!n&&!n.dead,resources:{load(){}},SoundManager:{},
 }:load(id.replace('./',''))});return exports;
}
const {Main}=load('Main');
load('SoundManager').SoundManager.playSfx=()=>{};
function setup(){const g=new Main();g.width=1080;g.height=1920;g.ui=node('UI');g.page='home';g.color=s=>s;
 g.uiNode=(p,name,x,y,w,h)=>{const n=node(name,x,y,w,h);p.children.push(n);return n;};
 g.text=(p,s,x,y,w,h,size,color)=>{const n=g.uiNode(p,s,x,y,w,h);const l=n.addComponent(Label);Object.assign(l,{string:s,fontSize:size,color});return l;};
 g.headerText=g.text;g.shopArt=(p,k,x,y,w,h)=>g.uiNode(p,'商店素材-'+k,x,y,w,h);
 g.shopButton=(n,f)=>n.run=f;g.intercept=()=>{};g.pressVisualFeedback=()=>{};g.layoutDialog=()=>{};
 g.chromeBounds=()=>({left:-540,bottom:-960});g.isYardCameraPage=()=>['home','pet','layout'].includes(g.page);
 g.toast=()=>{};g.closeDialog=()=>{g.dialog=null;g.nightThiefTarget=null;};g.playNightFireworks=()=>{g.fireworks=(g.fireworks||0)+1;};g.renderHeader=()=>{};g.petDisplayName=()=> '小伙伴';g.petAvatar=()=>{};
 g.data={gems:200,coins:999,pets:[{id:0,joy:30}]};g.dailyCandidate=()=>JSON.parse(JSON.stringify(g.data));g.commitShop=c=>{g.data=c;return true;};return g;}
function find(n,name){return n.name===name?n:n.children.map(c=>find(c,name)).find(Boolean);}
// 余额边界、展示扣费同源、保存失败不污染余额。
for(const balance of [0,199,200,201,400]){const g=setup();g.data.gems=balance;g.triggerNightThiefEvent(0);
 const body=find(g.dialog,'弹窗正文').getComponent(Label);assert.ok(body.string.includes('200钻石'));
 let price;g.addPriceTag=(p,c,a)=>price={c,a};g.closeDialog();g.triggerNightThiefEvent(0);assert.equal(price.a,200);assert.equal(price.c,'gems');
 find(g.dialog,'弹窗按钮-烟花驱赶').run();assert.equal(g.data.gems,balance<200?balance:balance-200);assert.equal(g.data.coins,999);}
{const g=setup();g.commitShop=()=>false;g.scareNightThiefWithGems(0);assert.equal(g.data.gems,200);assert.equal(g.data.pets[0].joy,30);}
// 正文五行、描边、按钮避让，节点不重建；按全角最坏宽度保守估算。
{const g=setup();g.addPriceTag=()=>{};g.triggerNightThiefEvent(0);const n=find(g.dialog,'弹窗正文'),l=n.getComponent(Label);
 assert.equal(l.isBold,true);assert.ok(l.fontSize>=30&&l.enableOutline);assert.ok(l.lineHeight*5+4<=n.h);
 for(const line of l.string.split('\n'))assert.ok([...line].length*l.fontSize<=n.w+1,'警报行宽');
 const b=find(g.dialog,'弹窗按钮-烟花驱赶');assert.ok(n.position.y-n.h/2>b.position.y+b.h/2+4);}
for(const checkedOutcome of [undefined,'healthy_hungry','sick_contagion','dirty_contagion','multi_drain']){
 const g=setup();const v={breedId:0,source:'yard',checkedOutcome};g.showStrayVisitorDialog(v);
 const hint=find(g.dialog,'访客风险说明');const l=hint.getComponent(Label);assert.ok(l.isBold&&l.enableOutline&&l.fontSize>=26);
 const lines=l.string.split('\n').reduce((sum,s)=>sum+Math.ceil([...s].length*l.fontSize/hint.w),0);assert.ok(lines*l.lineHeight<=hint.h,'领养风险行高');
 const b=find(g.dialog,'弹窗按钮-领养它');assert.ok(hint.position.y-hint.h/2>b.position.y+b.h/2);
 if(!checkedOutcome){const panel=g.dialog,button=find(panel,'弹窗按钮-看广告体检');g.rollStrayOutcome=()=> 'sick_contagion';g.requestRewardedAd=done=>done();
 // 真实回调通过事件桩捕获。
 assert.ok(button);assert.equal(g.dialog,panel);button.events.end();assert.equal(v.checkedOutcome,'sick_contagion');assert.equal(button.active,false);}
}
// 捕网落点与方向：原图口法线左上，翻转后左下，再逆时针旋转48度近乎竖直朝下。
function pose(mode,t){const g=setup();const b={node:node(),broom:node(),op:{},sparkles:[],mode,age:0,duration:1};g.brooms=[b];g.updateBrooms(t);return b.broom;}
const netStart=pose('net',.34),netEnd=pose('net',.58),shovel=pose('shovel',.58),broom=pose('broom',.58);
function mouth(n){const a=n.angle*Math.PI/180;return {x:n.position.x+61*Math.cos(a)+88*Math.sin(a),y:n.position.y+61*Math.sin(a)-88*Math.cos(a)};}
assert.ok(mouth(netStart).y-mouth(netEnd).y>120);assert.ok(netEnd.scale.y<0);assert.equal(netEnd.angle,48);
assert.ok(Math.abs(mouth(netEnd).x)<.001&&Math.abs(mouth(netEnd).y)<.001);
assert.equal(mouth(pose('net',.25)).y,mouth(pose('net',.32)).y);
assert.ok(mouth(pose('net',.9)).y>60);
for(const boundary of [.22,.34,.58,.70]){const a=mouth(pose('net',boundary-.00001)),b=mouth(pose('net',boundary+.00001));assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.1,'动作端点连续');}
const a=netEnd.angle*Math.PI/180,nx=-.7*Math.cos(a)+.7*Math.sin(a),ny=-.7*Math.sin(a)-.7*Math.cos(a);
assert.ok(ny<-.98&&Math.abs(nx)<.06,'网口向下');assert.notEqual(netEnd.angle,shovel.angle);assert.notEqual(netEnd.position.y,broom.position.y);
// 保留300秒庭院活动时钟，不按现实时间/跨日/暂停偷偷推进；稳定相位也必须恢复光照与文字。
for(const clock of [0,179.9,180,214.9,299.9,300,599.9,86400]){const g=setup();g.backgroundSprite={node:node()};g.sunLight=node();g.dayNightClock=clock;g.updateDayNight(.1);
 assert.equal(g.isNight,g.dayNightClock>=180);const badge=find(g.ui,'昼夜文字').getComponent(Label);assert.equal(badge.string.includes('夜晚'),g.isNight);
 g.nightBlend=g.isNight?1:0;g.page='profile';g.updateDayNight(0);assert.equal(g.sunLight.illuminance,g.isNight?20000:42000);const paused=g.dayNightClock;
 g.updateDayNight(86400);assert.equal(g.dayNightClock,paused);g.page='home';g.updateDayNight(0);assert.equal(g.sunLight.illuminance,g.isNight?20000:42000);
 const identity=g.dayNightBadge;g.nightShieldUntil=0;g.updateDayNight(0);assert.equal(g.dayNightBadge,identity);}
// 每个功能页共享夜色，但只染背景，不递归染文字。
for(const page of ['home','recruit','adventure','album','profile','shop','pet','bag','daily','diary','memorial','layout','signin','settings']){
 const g=setup();g.page=page;g.nightBlend=1;g.backgroundSprite={node:node()};g.sheet=node();
 for(const name of ['图鉴正式大底板','宠物主页底板']){const n=node(name);n.addComponent(Sprite);g.sheet.children.push(n);}
 g.recruitBackground=node();g.recruitBackground.addComponent(Sprite);g.advBgContainer=node();const road=node();road.addComponent(Sprite);g.advBgContainer.children.push(road);
 g.applyDayNightVisuals();assert.deepEqual(g.backgroundSprite.color.v,[107,123,179,255]);assert.deepEqual(road.getComponent(Sprite).color.v,[107,123,179,255]);
 assert.deepEqual(g.sheet.children[1].getComponent(Sprite).color.v,[200,207,233,255]);
 g.nightBlend=0;g.applyDayNightVisuals();assert.deepEqual(road.getComponent(Sprite).color.v,[255,255,255,255]);
}
{const g=setup();g.triggerNightThiefEvent(0);g.scareNightThiefWithGems(0);g.scareNightThiefWithGems(0);assert.equal(g.data.gems,0);assert.equal(g.fireworks,1);}
{const g=setup();g.nightThiefTarget=0;g.commitShop=()=>false;g.scareNightThiefWithGems(0);assert.equal(g.fireworks,undefined);assert.equal(g.data.gems,200);}
{const g=setup();g.brooms=[{mode:'net',node:node()}];g.playToolFx('net',{});assert.equal(g.brooms.length,1);}
{const g=setup();delete g.playNightFireworks;g.playNightFireworks();const fx=g.nightEffect;
 assert.equal(fx.sparks.length,450);assert.equal(fx.node.children.length,5);assert.equal(new Set(fx.blooms.map(b=>b.kind)).size,3);
 assert.equal(new Set(fx.sparks.map(s=>s.layer)).size,5);assert.ok(fx.blooms[4].start-fx.blooms[3].start<.2);
 for(const time of [.2,.73,1,1.65,2.8,3.9,5.9]){fx.age=time;g.updateNightFireworks(0);assert.equal(fx.node.children.length,5);
  assert.ok(fx.blooms.reduce((n,b)=>n+b.g.ops.length,0)<1200,'绘制预算');
  for(const b of fx.blooms)for(const op of b.g.ops)if(op[0]==='circle'){assert.ok(Math.abs(op[1])<=278&&op[2]<=530&&op[2]>=-205,'避让入口及顶底栏');}}
 fx.age=.2;g.updateNightFireworks(0);assert.ok(fx.blooms[0].g.ops.filter(o=>o[0]==='circle').length>=10,'升空亮核与尾迹');
 fx.age=1;g.updateNightFireworks(0);assert.ok(fx.blooms[0].g.ops.some(o=>o[0]==='line'),'主花轨迹');
 fx.age=2;g.updateNightFireworks(0);assert.ok(fx.blooms[0].g.ops.some(o=>o[0]==='circle'&&o[3]===2.4),'二次绽放');
 assert.ok(!fx.node.events&&fx.node.children.every(n=>!n.events),'无吞触摸层');
 const ordinary=node('普通按钮');g.ui.children.push(ordinary);ordinary.run=()=>g.clicked=true;ordinary.run();assert.equal(g.clicked,true);
 g.appHidden=true;g.updateNightFireworks(.1);assert.equal(g.nightEffect,null);g.appHidden=false;g.updateNightFireworks(.1);assert.equal(g.nightEffect,null);
 g.playNightFireworks();g.page='shop';g.updateNightFireworks(.1);assert.equal(g.nightEffect,null);
 g.page='home';g.playNightFireworks();g.nightEffect.node.dead=true;g.updateNightFireworks(.1);assert.equal(g.nightEffect,null);
 g.playNightFireworks();g.nightEffect.age=6.5;g.updateNightFireworks(0);assert.equal(g.nightEffect,null); }
// 自制音频真实方法，验证静音、冷却、隐藏停止和恢复不补播。
{const s=load('SoundManager').SoundManager;delete s.playSfx;let started=0,stopped=0;
 s.ctx={state:'running',currentTime:10,sampleRate:1000,destination:{},createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)}),createBufferSource:()=>({connect(){},disconnect(){},start(){started++;},stop(){stopped++;}}),suspend(){this.state='suspended';return Promise.resolve();},resume(){this.state='running';return Promise.resolve();}};
 s.getCtx=()=>s.ctx;s.lastSfxAt={};s.playSfx('alarm');s.playSfx('alarm');assert.equal(started,1);s.setSfxEnabled(false);assert.equal(stopped,1);s.playSfx('fireworks');assert.equal(started,1);s.setSfxEnabled(true);s.playSfx('fireworks');assert.equal(started,2);s.onAppHide();assert.equal(stopped,2);s.onAppShow();assert.equal(started,2);
}
console.log('通过：烟花结算/失败/重入/五朵三类型五层450数据粒子与六节点预算生命周期，捕网连续5阶段/网口落点/重入，14页面夜色与昼夜边界，警报静音/隐藏停止/恢复不补播。非目视或真机验收。');
