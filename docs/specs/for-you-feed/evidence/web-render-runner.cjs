const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('fs');
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try {
 const page = await browser.newPage();
 await page.goto('http://localhost:3001/dev/home?parity=1&state=row-cases',{timeout:90000});
 const verify = eval('(' + fs.readFileSync('scripts/verify-home-rows-layout.js','utf8') + ')');
 const result = await verify(page);
 fs.writeFileSync('docs/specs/for-you-feed/evidence/web-render-layout.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify({cases:result.cases,failures:result.failures,errors:result.errors,states:result.states}));
 for (const width of [390,1280]) {
 await page.setViewportSize({width,height:900});
 await page.goto('http://localhost:3001/dev/home?parity=1&state=row-cases');
 await page.locator('[data-home-row="bookmark:own-multi"]').waitFor();
 await page.screenshot({path:`docs/specs/for-you-feed/evidence/web-home-${width}.png`,fullPage:true});
 }
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
