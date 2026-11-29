const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const results = [];
(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true});
 try {
  for (const touch of [false,true]) for (const width of [390,430]) {
   const context = await browser.newContext({viewport:{width,height:844},isMobile:touch,hasTouch:touch});
   const page = await context.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8087/index.html');
   await page.waitForFunction(()=>window.cc?.director?.getScene()?.children.some(n=>n.components.some(c=>c.onWorldTouchStart)));
   await page.evaluate(async()=>{
    window.main=cc.director.getScene().children.flatMap(n=>n.components).find(c=>c.onWorldTouchStart);
    window.walk=n=>[n,...n.children.flatMap(walk)];
    window.samples=[];const engine=await System.import('cc');
    engine.input.on(engine.Input.EventType.TOUCH_MOVE,()=>samples.push({x:main.yardPanX,z:main.yardPanZ,page:main.page,offset:main.dailyScroll?.getScrollOffset().y}));
    // 仅独立context内的新存档；禁止连接用户现有浏览器或清空任何存档。
    main.open('home');
   });
   await page.waitForTimeout(700);
   const session=await context.newCDPSession(page);
   const point=expression=>page.evaluate(expression=>{
    const n=eval(expression);if(!n?.activeInHierarchy)throw Error('目标不可见 '+expression);
    const v=main.uiCamera.worldToScreen(n.worldPosition,new cc.Vec3());const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect();
    return{x:r.x+v.x/canvas.width*r.width,y:r.y+(1-v.y/canvas.height)*r.height};
   },expression);
   const drag=async(x,y,dx,dy,cancel=false)=>{
    if(touch){await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
     for(let i=1;i<=20;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/20,y:y+dy*i/20}]});
     await session.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    }else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:20});await page.mouse.up();}
    await page.waitForTimeout(600);
   };
   const tap=async expression=>{const p=await point(expression);if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);await page.waitForTimeout(600);};
   const before=await page.evaluate(()=>({x:main.yardPanX,z:main.yardPanZ,coins:main.data.coins,gems:main.data.gems,poops:JSON.stringify(main.data.poops)}));
   await drag(width/2,400,65,45);
   const after=await page.evaluate(()=>({x:main.yardPanX,z:main.yardPanZ,coins:main.data.coins,gems:main.data.gems,poops:JSON.stringify(main.data.poops),page:main.page}));
   assert(Math.abs(after.x-before.x)>.1,'庭院拖动未平移');assert.equal(after.page,'home');
   for(const key of ['coins','gems','poops'])assert.equal(after[key],before[key],'拖动误触奖励/清理');
   await tap("main.ui.getChildByName('每日任务入口')");assert.equal(await page.evaluate(()=>main.page),'daily');
   const panel=await page.evaluate(()=>{window.panel=main.sheet;window.scroll=main.dailyScroll;return main.dailyScroll.getScrollOffset().y;});
   const p=await point("walk(main.sheet).find(n=>n.name==='每日任务-rest').children.find(n=>n.name==='前往')");
   await drag(p.x,p.y,0,-100);
   const offset=await page.evaluate(()=>main.dailyScroll.getScrollOffset().y);
   assert(offset>panel+30,'按钮起拖未滚动');assert.equal(await page.evaluate(()=>main.page),'daily','按钮起拖误跳转');
   assert(await page.evaluate(()=>main.sheet===panel&&main.dailyScroll===scroll),'滚动重建面板');
   await tap("main.sheet.getChildByName('收起')");assert.equal(await page.evaluate(()=>main.page),'home');
   if(touch)await drag(width/2,400,40,20,true);
   const resumeBefore=await page.evaluate(()=>main.yardPanX);await drag(width/2,400,-65,-35);
   const resumed=await page.evaluate(()=>main.yardPanX);assert(Math.abs(resumed-resumeBefore)>.1,'切页/取消后拖动失效');
   const samples=await page.evaluate(()=>window.samples);assert(samples.filter(s=>s.page==='home').length>=20,'缺少连续庭院移动采样');
   assert.deepEqual(errors,[]);
   results.push({width,touch,before,after,offset,resumed,samples});console.log(JSON.stringify({width,touch,pan:after.x,offset,resumed,samples:samples.length}));
   await context.close();
  }
 }finally{await browser.close();fs.writeFileSync(path.join(__dirname,'../temp/input-regression.json'),JSON.stringify(results,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1;});
