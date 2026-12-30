(()=>{"use strict";
const root=document.documentElement,embedded=window.parent!==window,media=window.matchMedia?.("(prefers-color-scheme: dark)");
const safePreference=v=>["dark","light","auto"].includes(v)?v:"dark";
const actualTheme=v=>v==="auto"?(media?.matches?"dark":"light"):v;
function applyTheme(preference,emit=true){
 const pref=safePreference(preference),actual=actualTheme(pref);
 root.dataset.theme=actual;
 const picker=document.getElementById("pageTheme");if(picker)picker.value=pref;
 if(emit)window.dispatchEvent(new CustomEvent("av-theme-changed",{detail:{theme:actual}}));
}
let preference="dark";
if(embedded){
 document.body.classList.add("embedded-page");
 try{preference=safePreference(window.parent.document.documentElement.dataset.theme||"dark")}catch{}
}else{
 document.body.classList.add("standalone-page");
 try{preference=safePreference(localStorage.getItem("av-theme-preference")||"dark")}catch{}
}
applyTheme(preference,false);
window.addEventListener("message",event=>{
 if(!embedded||event.source!==window.parent||event.origin!==location.origin)return;
 if(event.data?.type==="av-theme")applyTheme(event.data.theme,true);
});
const picker=document.getElementById("pageTheme");
picker?.addEventListener("change",()=>{
 preference=safePreference(picker.value);
 try{localStorage.setItem("av-theme-preference",preference)}catch{}
 applyTheme(preference,true);
 if(embedded)try{window.parent.postMessage({type:"av-theme-change",theme:preference},location.origin)}catch{}
});
media?.addEventListener?.("change",()=>{if(preference==="auto")applyTheme("auto",true)});
})();