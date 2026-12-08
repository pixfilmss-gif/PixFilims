const stage=document.querySelector(".work-stage");
const player=document.querySelector("#work-player");
const photo=document.querySelector("#work-photo");
const strip=document.querySelector(".rack-scroll");
const thumbs=[...strip.querySelectorAll(".work-thumb")];
const reduce=matchMedia("(prefers-reduced-motion: reduce)");
function previewMotion(){if(!player.hidden && !reduce.matches)player.play().catch(()=>{});}
function selectWork(index){
 const work=workLibrary[index];
 thumbs.forEach((button,i)=>button.setAttribute("aria-pressed",String(i===index)));
 player.pause();player.hidden=!work.video;photo.hidden=!!work.video;
 if(work.video){player.poster=work.cover;player.src=work.video;player.setAttribute("aria-label",work.title);previewMotion();}
 else{photo.src=work.cover;photo.alt=work.title;}
}
thumbs.forEach((b,i)=>b.onclick=()=>selectWork(i));
stage.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")previewMotion()});
stage.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")player.pause()});
document.querySelector(".rack-prev").onclick=()=>strip.scrollBy({left:-(thumbs[0].offsetWidth+12)*3,behavior:reduce.matches?"instant":"smooth"});
document.querySelector(".rack-next").onclick=()=>strip.scrollBy({left:(thumbs[0].offsetWidth+12)*3,behavior:reduce.matches?"instant":"smooth"});
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)player.pause()}).observe(stage);
