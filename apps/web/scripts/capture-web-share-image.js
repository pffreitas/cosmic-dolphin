// Run in a named Playwright CLI session against the local web app:
// playwright-cli -s=web-brand-refresh run-code --filename=apps/web/scripts/capture-web-share-image.js
// eslint-disable-next-line @typescript-eslint/no-unused-expressions -- CLI evaluates this entry function.
async page => {
  await page.setViewportSize({width:1200,height:630});
  await page.addInitScript(()=>localStorage.setItem('theme','light'));
  await page.goto('http://localhost:3002/',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>document.fonts.ready);
  await page.addStyleTag({content:'nextjs-portal{display:none} *,*::before,*::after{animation:none!important;transition:none!important}'});
  await page.locator('header img:visible').evaluate(img=>img.decode());
  await page.locator('picture img').first().evaluate(img=>img.decode());
  await page.screenshot({path:'apps/web/public/reading/bookmark-manager-v0.jpg',type:'jpeg',quality:90});
  await page.screenshot({path:'apps/web/public/reading/bookmark-manager.jpg',type:'jpeg',quality:90});
}
