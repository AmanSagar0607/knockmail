import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
const origin = process.env.KNOCKMAIL_REVIEW_ORIGIN || "http://localhost:3000";
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
mkdirSync(".auth-test-results",{recursive:true});
try {
 for(const theme of ["light","dark"]){
  await page.addInitScript(value=>localStorage.setItem("theme",value),theme);
  for(const width of [1440,768,390,320]){
   await page.setViewportSize({width,height:1000});
   const response=await page.goto(origin);assert.equal(response.status(),200);
   await expect(page.getByRole("heading",{level:1})).toHaveText("Find the right email.Make the right introduction.");
   await expect(page.locator("html")).toHaveClass(new RegExp(theme));
   await expect(page.locator(".brand-character-lineup img")).toHaveCount(6);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.screenshot({path:`.auth-test-results/home-${theme}-${width}.png`,fullPage:true,animations:"disabled"});
  }
 }
 await page.getByRole("link",{name:"How it works",exact:true}).first().press("Enter");
 await expect(page.locator("#brand-how-heading")).toBeInViewport();
 const question=page.locator(".brand-faq summary").first();await question.press("Enter");
 await expect(page.locator(".brand-faq details").first()).toHaveAttribute("open","");
 await page.getByRole("link",{name:"Open email finder",exact:true}).first().click();
 await page.waitForURL(url=>url.pathname==="/login"&&url.searchParams.get("next")==="/email-finder");
 await page.goto(origin+"/brand");
 await page.getByRole("tab",{name:"KnockIcons",exact:true}).click();
 await page.getByLabel("Search the icon library").fill("privacy");
 await expect(page.getByRole("link",{name:"Download privacy SVG"})).toBeVisible();
 await page.getByRole("tab",{name:"Characters",exact:true}).click();
 await page.getByLabel("Character",{exact:true}).selectOption("trace");
 await page.getByLabel("Expression",{exact:true}).selectOption("success");
 await expect(page.getByRole("img",{name:"Loop, success expression"})).toBeVisible();
 await page.getByRole("tab",{name:"Components",exact:true}).click();
 await page.getByRole("button",{name:"Example action",exact:true}).click();
 await expect(page.getByRole("status")).toContainText("Example action completed.");
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const reviewRoutes = async (reviewPage,routes) => {
  reviewPage.on("pageerror",error=>errors.push(error.message));
  for(const theme of ["light","dark"]){
   await reviewPage.addInitScript(value=>localStorage.setItem("theme",value),theme);
   for(const width of [320,768,1440]){
    await reviewPage.setViewportSize({width,height:1000});
    for(const route of routes){
     await reviewPage.goto(origin+route);
     await expect(reviewPage.getByRole("heading",{level:1}).first()).toBeVisible();
     await expect(reviewPage.locator("main:visible").last()).toBeVisible();
     const overflow=await reviewPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
     if(overflow){
      const elements=await reviewPage.evaluate(()=>[...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>el.tagName+"."+el.className));
      assert.fail(`${route} ${theme} ${width}: horizontal overflow: ${elements.join(", ")}`);
     }
     await reviewPage.screenshot({path:`.auth-test-results/review-${route.replaceAll("/","")}-${theme}-${width}.png`,fullPage:true,animations:"disabled"});
    }
   }
  }
 };
 await reviewRoutes(page,["/login","/signup","/privacy","/brand","/admin","/design-review-missing-page"]);
 if(process.env.KNOCKMAIL_REVIEW_STORAGE){
  const signedIn=await browser.newContext({storageState:process.env.KNOCKMAIL_REVIEW_STORAGE,reducedMotion:"reduce"});
  await reviewRoutes(await signedIn.newPage(),["/email-finder","/email-verifier","/domain-search","/account","/discovery-history"]);
  await signedIn.close();
 }
 assert.deepEqual(errors,[]);
 console.log("PASS eight homepage viewport/theme combinations, reduced motion, keyboard anchor/FAQ, authenticated finder redirect, catalogue tabs, icon search, expression selection and component interaction; eleven shared pages reviewed at three widths in both themes when storage is supplied; no page errors.");
}finally{await browser.close()}
