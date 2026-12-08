const art=document.querySelector(".process-art");
if(art)new IntersectionObserver(([e],o)=>{if(e.isIntersecting){art.classList.add("play");o.disconnect()}}).observe(art);
document.querySelectorAll(".service-tile").forEach(a=>a.onclick=()=>document.querySelector(a.hash).open=true);
const sequence=document.querySelector(".film-process");
if(sequence)new IntersectionObserver(entries=>sequence.classList.toggle("running",entries[0].isIntersecting)).observe(sequence);
