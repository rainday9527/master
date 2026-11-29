const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const results=[];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const embedded of [false,true]) for(const touch of [false,true]) for(const width of [390,430]){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:touch,hasTouch:touch});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const session=await context.newCDPSession(page);
 await context.addInitScript(()=>{
 window.domEvents=[];
 for(const type of ['pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel','resize','focus','blur'])addEventListener(type,e=>{if(window.domEvents.length<600)window.domEvents.push({type,t:performance.now(),target:e.target?.id||e.target?.tagName,x:e.clientX,y:e.clientY});},true);
 });
 for(const phase of ['cold','reload']){
 if(phase==='cold')await page.goto('http://127.0.0.1:8087/'+(embedded?'preview.html':''));else await page.reload();
 const frame=embedded?await (await page.waitForSelector('iframe')).contentFrame():page;
 await frame.waitForFunction(()=>window.cc?.director?.getScene()?.children.some(n=>n.components.some(c=>c.onWorldTouchStart)),{},{timeout:60000});
 await frame.evaluate(async()=>{
 window.main=cc.director.getScene().children.flatMap(n=>n.components).find(c=>c.onWorldTouchStart);
 window.walk=n=>[n,...n.children.flatMap(walk)];window.samples=[];
 const e=await System.import('cc');window.engine=e;
 for(const type of [e.Input.EventType.TOUCH_START,e.Input.EventType.TOUCH_MOVE,e.Input.EventType.TOUCH_END,e.Input.EventType.TOUCH_CANCEL])e.input.on(type,event=>samples.push({type,t:performance.now(),x:main.yardPanX,z:main.yardPanZ,page:main.page,offset:main.dailyScroll?.getScrollOffset().y,blocked:main.blockedUntil-Date.now(),dialog:!!main.dialog,touches:main.yardTouches.size,location:{x:event.getLocation().x,y:event.getLocation().y}}));
 });
 const point=async expression=>{
 const local=await frame.evaluate(expression=>{const n=eval(expression);if(!n?.activeInHierarchy)throw Error('目标不可见 '+expression);const v=main.uiCamera.worldToScreen(n.worldPosition,new cc.Vec3());const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect();return{x:r.x+v.x/canvas.width*r.width,y:r.y+(1-v.y/canvas.height)*r.height,w:innerWidth,h:innerHeight};},expression);
 if(!embedded)return local;
 const box=await page.locator('iframe').boundingBox();return{x:box.x+local.x*box.width/local.w,y:box.y+local.y*box.height/local.h};
 };
 const tap=async expression=>{const p=await point(expression);if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);};
 const snapshot=()=>frame.evaluate(()=>({t:performance.now(),page:main.page,x:main.yardPanX,z:main.yardPanZ,offset:main.dailyScroll?.getScrollOffset().y,blocked:main.blockedUntil-Date.now(),dialog:!!main.dialog,gm:!!main.gmPanel,focus:document.hasFocus(),active:document.activeElement?.id,fullscreen:!!document.fullscreenElement,canvas:(()=>{const c=document.querySelector('canvas'),r=c.getBoundingClientRect();return{width:c.width,height:c.height,x:r.x,y:r.y,w:r.width,h:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height*.47)?.id};})(),ortho:main.worldCamera.orthoHeight,zoom:main.yardZoom,ui:main.ui.children.filter(n=>n.activeInHierarchy).map(n=>n.name)}));
 const drag=async(p,dx,dy)=>{
 if(touch){await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});for(let i=1;i<=12;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+dx*i/12,y:p.y+dy*i/12}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 else{await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+dx,p.y+dy,{steps:12});await page.mouse.up();}
 };
 await frame.waitForFunction(()=>walk(main.node).some(n=>n.name==='登录开始游戏按钮'&&n.activeInHierarchy));
 await frame.waitForFunction(()=>{const el=document.getElementById('cp-boot-splash');return !el||getComputedStyle(el).pointerEvents==='none';});
 const login=await snapshot();await tap("walk(main.node).find(n=>n.name==='登录开始游戏按钮')");
 await frame.waitForFunction(()=>main.page==='home',{},{timeout:90000}).catch(async e=>{console.log('启动超时',JSON.stringify(await snapshot()),JSON.stringify(await frame.evaluate(()=>({events:domEvents,samples,html:document.body.innerHTML.slice(-5000)}))));await page.screenshot({path:'temp/input-start-timeout.png'});throw e;});
 const before=await snapshot();await drag({x:width/2,y:400},65,45);const after=await snapshot();
 if(embedded&&touch)console.log('嵌入坐标',JSON.stringify(await page.evaluate(()=>({w:innerWidth,h:innerHeight,v:{w:visualViewport.width,h:visualViewport.height,s:visualViewport.scale,x:visualViewport.offsetLeft,y:visualViewport.offsetTop},scroll:[scrollX,scrollY],frame:document.querySelector('iframe').getBoundingClientRect().toJSON(),native:document.body.className}))),JSON.stringify(await point("main.ui.getChildByName('每日任务入口')")));
 await tap("main.ui.getChildByName('每日任务入口')");
 await frame.waitForFunction(()=>main.page==='daily'&&main.dailyScroll).catch(async e=>{console.log('任务入口失败',JSON.stringify(await snapshot()),JSON.stringify(await frame.evaluate(()=>({samples,events:domEvents}))));await page.screenshot({path:'temp/input-daily-timeout.png'});throw e;});
 const dailyBefore=await snapshot();const p=await point("walk(main.sheet).find(n=>n.name==='每日任务-rest').children.find(n=>n.name==='前往')");
 await drag(p,0,-100);const dailyAfter=await snapshot();
 const host=await page.evaluate(()=>({width:innerWidth,height:innerHeight,visualWidth:visualViewport.width,focus:document.hasFocus(),active:document.activeElement?.tagName}));
 const result={embedded,touch,width,phase,host,login,before,after,dailyBefore,dailyAfter,panPassed:Math.abs(after.x-before.x)>.1,scrollPassed:dailyAfter.offset>dailyBefore.offset+30&&dailyAfter.page==='daily',errors:[...errors],samples:await frame.evaluate(()=>samples),domEvents:await frame.evaluate(()=>domEvents)};
 results.push(result);console.log(JSON.stringify({embedded,touch,width,phase,pan:after.x-before.x,scroll:dailyAfter.offset-dailyBefore.offset,homeDelay:after.t-before.t,gate:before.blocked,focus:before.focus,errors}));
 if(embedded&&touch&&width===430&&phase==='reload'){
 await tap("main.sheet.getChildByName('收起')");
 await frame.evaluate(async()=>{await new Promise(resolve=>engine.resources.load('art/yard/butterfly-net/spriteFrame',engine.SpriteFrame,()=>resolve()));main.playToolFx('net',new engine.Vec3(0,0,0));window.stepNet=main.updateBrooms.bind(main);main.updateBrooms=()=>{};});
 for(const [name,dt]of [['start',.13],['close',.624],['return',.416]]){await frame.evaluate(dt=>stepNet(dt),dt);await page.waitForTimeout(100);await page.screenshot({path:'temp/net-'+name+'-11-29.png'});}
 await frame.evaluate(()=>{main.playNightFireworks();window.stepFire=main.updateNightFireworks.bind(main);main.updateNightFireworks=()=>{};stepFire(1.1);});await page.waitForTimeout(100);await page.screenshot({path:'temp/fireworks-multi-11-29.png'});
 }

 }
 await context.close();
 }
 }finally{await browser.close();fs.writeFileSync(path.join(__dirname,'../temp/input-cold-start-11-29.json'),JSON.stringify(results,null,2));}
 if(results.length!==16||results.some(r=>!r.panPassed||!r.scrollPassed||r.errors.length))process.exitCode=1;
})().catch(e=>{console.error(e);fs.writeFileSync(path.join(__dirname,'../temp/input-cold-start-11-29.json'),JSON.stringify(results,null,2));process.exitCode=1;});
