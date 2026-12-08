const subjects=[
 [["Director","Toritapro"],["Producer",""],["Executive Producer",""],["Line Producer",""]],
 [["Story First",""],["Emotion in Every Frame",""],["Global Reach",""],["Beyond Borders",""]],
 [["Shape stories",""],["Move audiences",""],["Create cinematic experiences",""],["Creativity without limits",""]],
 [["Cinematic storytelling",""],["Live-action production",""],["AI innovation",""],["Advertising that moves people and brands",""]]
];
const display=document.querySelector(".glass-display");
const plates=display.querySelector(".plates");
const heading=display.querySelector("h2");
const editable=new URLSearchParams(location.search).has("edit");
const storageKey="pix-about-glass-cards-v1";
let saved={};
try{saved=JSON.parse(localStorage.getItem(storageKey)||"{}")||{}}catch{}
let section=0,opener;
function element(tag,cls,text){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text)node.textContent=text;
 return node;
}
function profileUrl(text){
 if(!text)return "";
 const url=new URL(text);
 if(!["http:","https:"].includes(url.protocol))throw Error("Use an https:// or http:// profile link.");
 return url.href;
}
async function smallImage(file){
 const bitmap=await createImageBitmap(file);
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=380;
 const width=Math.min(bitmap.width,bitmap.height);
 canvas.getContext("2d").drawImage(bitmap,(bitmap.width-width)/2,(bitmap.height-width)/2,width,width,0,0,380,380);
 bitmap.close();
 return canvas.toDataURL("image/webp",.8);
}
function drawCards(){
 plates.replaceChildren();
 subjects[section].forEach(([role,initialName],index)=>{
  const key=section+"-"+index, data=saved[key]||{};
  const tile=element("article","glass-tile");
  tile.style.setProperty("--phase",(-index*.9)+"s");
  const face=element(data.portfolio||data.social?"a":"div","portrait");
  if(face.tagName==="A"){face.href=profileUrl(data.portfolio||data.social);face.target="_blank";face.rel="noopener noreferrer"}
  if(data.photo){const image=element("img");image.src=data.photo;image.alt=data.name||initialName||role;face.append(image)}
  else{const vacant=element("span","empty-mat");vacant.setAttribute("aria-hidden","true");face.append(vacant)}
  const caption=element("span","tile-caption");caption.append(element("strong","",role));
  if(data.name||initialName)caption.append(element("span","",data.name||initialName));
  if(face.tagName==="A")caption.append(element("small","","↗"));
  face.append(caption);tile.append(face);
  if(editable){const edit=element("button","edit-card","Edit card");edit.onclick=()=>openEditor(key,role,initialName);tile.append(edit)}
  plates.append(tile);
 });
}
const editor=element("form","card-editor");
editor.hidden=true;
editor.innerHTML='<label>Name<input name="name" maxlength="90"></label><label>Photo<input name="photo" type="file" accept="image/*"></label><label>Portfolio URL<input name="portfolio" type="url"></label><label>Social profile URL<input name="social" type="url"></label><p role="status"></p><div><button type="submit">Save card</button> <button type="button" class="cancel-edit">Cancel</button></div>';
display.append(editor);
function openEditor(key,role,initialName){
 const data=saved[key]||{};
 editor.reset();editor.dataset.key=key;
 editor.elements.name.value=data.name||initialName;editor.elements.portfolio.value=data.portfolio||"";editor.elements.social.value=data.social||"";
 editor.querySelector("[role=status]").textContent="";editor.hidden=false;plates.hidden=true;heading.textContent=role;editor.elements.name.focus();
}
function finishEdit(){editor.hidden=true;plates.hidden=false;heading.textContent=opener.textContent;drawCards()}
editor.querySelector(".cancel-edit").onclick=finishEdit;
editor.onsubmit=async e=>{
 e.preventDefault();const fields=editor.elements,key=editor.dataset.key;
 const button=editor.querySelector("[type=submit]");button.disabled=true;
 try{
  const data={...saved[key],name:fields.name.value.trim(),portfolio:profileUrl(fields.portfolio.value.trim()),social:profileUrl(fields.social.value.trim())};
  if(fields.photo.files[0])data.photo=await smallImage(fields.photo.files[0]);
  const next={...saved,[key]:data};
  localStorage.setItem(storageKey,JSON.stringify(next));saved=next;finishEdit();
 }catch(err){editor.querySelector("[role=status]").textContent="Could not save this card. Check the image, links and browser storage."}
 finally{button.disabled=false}
};
document.querySelectorAll("[data-topic]").forEach(b=>b.onclick=()=>{
 opener=b;section=Number(b.dataset.topic);finishEdit();display.showModal();
});
display.querySelector(".close").onclick=()=>display.close();
display.addEventListener("click",e=>{
 if(e.target!==display)return;
 const r=display.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)display.close();
});
display.addEventListener("close",()=>opener?.focus());
