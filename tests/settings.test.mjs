import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import vm from "node:vm";

const ui = new URL("../web/public/",import.meta.url);
const source = file => readFileSync(new URL(file,ui),"utf8");
test("no JS-triggered feedback or vibration permission",()=>{
  for(const file of readdirSync(ui).filter(name=>name.endsWith(".js"))){
    assert.doesNotMatch(source(file), /\bvibrate\s*\(|\bhaptics?\b/i);
  }
  assert.doesNotMatch(readFileSync(new URL("../android/AndroidManifest.xml",import.meta.url),"utf8"),/permission.VIBRATE/);
});

test("grouped player preferences adapt to web and Android",()=>{
  for(const native of [false,true]){
    let result;
    const window = {HushAndroid:native};
    const context=vm.createContext({
      window,location:{protocol:native?"http:":"https:"},fetch:async()=>({ok:false}),
      st:{quality:160}, esc:String, I:String, pref:key=>key,
      block:(action,name)=>name, btn:(action,label)=>label, show:(_,html)=>{result=html;}
    });
    const plus=source("plus.js");
    const setup=plus.slice(plus.indexOf("function settingGroup"),plus.indexOf("function profile()"));
    vm.runInContext(source("android.js")+"\n"+setup,context);
    vm.runInContext("settings()",context);
    assert.ok(result.includes("Stream quality")&&result.includes("160 kbps"));
    assert.equal(result.includes("Media controls & island"),native);
    assert.equal(result.includes("Download for Android"),!native);
  }
});
