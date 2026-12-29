
const variantNames = {workspace:"Workspace",flow:"Focus Flow",studio:"Review Studio"};
const viewDescriptions = {sources:["Wybierz źródła i przygotuj dane książki do edycji.","Choose sources and prepare book metadata."],results:["Edytuj pobrane wartości lub skopiuj je do Calibre.","Edit fetched values or copy them to Calibre."],"sync-panel":["Porównaj obecne i proponowane wartości, a następnie wybierz zmiany.","Compare current and proposed values, then select changes."],report:["Znajdź książki wymagające uzupełnienia i przejdź do ich edycji.","Find books with missing data and open them for editing."]};
function refreshContext(){
 const steps=["sources","results","sync-panel"], stage=steps.indexOf(activeView), loaded=!byId("results").hidden || !byId("sync-panel").hidden;
 byId("page-eyebrow").textContent=variantNames[document.body.dataset.variant].toUpperCase()+" / "+(stage<0?translate("BIBLIOTEKA","LIBRARY"):"0"+(stage+1));
 byId("page-desc").textContent=translate(...viewDescriptions[activeView]);
 byId("side-title").textContent=loaded?(byId("f-title").value||calibreRecord?.current?.["Tytuł"]||translate("Wczytane dane","Loaded data")):translate("Brak wczytanej książki","No book loaded");
 byId("side-sub").textContent=loaded?(byId("f-authors").value||calibreRecord?.current?.["Autorzy"]||""):translate("Zacznij od wybrania źródeł.","Start by choosing sources.");
 const n=loaded?(stage===2?3:2):0;
 byId("side-progress-fill").style.width=(n/3*100)+"%";
 byId("side-progress-text").textContent=translate(`${n} / 3 etapów`,`${n} / 3 steps`);
 for(const b of viewButtons){ const i=steps.indexOf(b.dataset.view); b.dataset.done=String(loaded && i>=0 && i<stage); }
 const art=byId("results").querySelector(".bookicon");
 const cover=calibreRecord?.cover;
 if(cover && !art.querySelector("img")){const img=document.createElement("img");img.alt=translate("Obecna okładka","Current cover");img.src="data:image/jpeg;base64,"+cover;art.replaceChildren(img);}
 if(!cover && art.querySelector("img"))art.textContent="▤";
 const list=byId("review-jump-list");list.replaceChildren();
 for(const group of byId("sync-fields").querySelectorAll(".sync-group:not([hidden])")){const b=document.createElement("button");b.type="button";b.textContent=group.querySelector("h4").textContent;b.addEventListener("click",()=>group.scrollIntoView({behavior:"smooth",block:"start"}));list.append(b);}
}
function setVariant(v){if(!(v in variantNames))v="workspace";document.body.dataset.variant=v;for(const b of document.querySelectorAll("[data-variant-button]"))b.setAttribute("aria-pressed",String(b.dataset.variantButton===v));refreshContext();}
for(const b of document.querySelectorAll("[data-variant-button]"))b.addEventListener("click",()=>setVariant(b.dataset.variantButton));
byId("side-settings").addEventListener("click",()=>byId("library-settings").click());
byId("side-shortcuts").addEventListener("click",()=>byId("shortcut-dialog").showModal());
byId("back-sources").addEventListener("click",()=>navigate("sources"));
function fillDemo(){
 for(const id of ["lc-enabled","gr-enabled"]){byId(id).checked=true;byId(id).dispatchEvent(new Event("change",{bubbles:true}));}
 for(const [id,value] of [["lc-url","https://lubimyczytac.pl/ksiazka/diuna"],["gr-url","https://www.goodreads.com/book/show/234225.Dune"],["opf-path",demoRoot+"\\Diuna (27)\\metadata.opf"]]){byId(id).value=value;byId(id).dispatchEvent(new Event("input",{bubbles:true}));}
}
byId("demo-fill").addEventListener("click",()=>{fillDemo();notify(translate("Uzupełniono przykładowe dane.","Sample data filled."));});
byId("demo-review").addEventListener("click",()=>{fillDemo();const prev=skipResults.checked;skipResults.checked=true;extractButton.click();skipResults.checked=prev;});
// skip preference is checked asynchronously by extract handler; go to review after it is ready.
byId("demo-review").addEventListener("click",()=>{let tries=0;const timer=setInterval(()=>{if(!byId("sync-panel").hidden){clearInterval(timer);navigate("sync-panel");}else if(++tries>30)clearInterval(timer);},50);});
byId("metadata-search").addEventListener("input",()=>{const q=byId("metadata-search").value.trim().toLocaleLowerCase();let count=0;for(const row of byId("fields").querySelectorAll(".field")){row.hidden=!!q&&!((row.textContent+" "+row.querySelector("input,textarea").value).toLocaleLowerCase().includes(q));if(!row.hidden)count++;}for(const g of byId("fields").querySelectorAll(".group"))g.hidden=!g.querySelector(".field:not([hidden])");byId("metadata-empty").hidden=count>0;});
byId("copy-all").addEventListener("click",()=>copyText([...fields].filter(([,el])=>el.value.trim()).map(([label,el])=>label+": "+el.value).join("\n")));
byId("review-search").addEventListener("input",()=>{updateReviewState();refreshContext();});
byId("sync-filter").addEventListener("change",refreshContext);
byId("language").addEventListener("change",()=>{refreshContext();for(const id of ["metadata-search","review-search"]){byId(id).placeholder=translate("Szukaj pola…","Search fields…");}});
const drop=byId("new-cover-button").parentElement;drop.addEventListener("dragover",e=>{e.preventDefault();drop.querySelector(".cover-file-actions").classList.add("dragover");});drop.addEventListener("dragleave",()=>drop.querySelector(".cover-file-actions").classList.remove("dragover"));drop.addEventListener("drop",e=>{e.preventDefault();drop.querySelector(".cover-file-actions").classList.remove("dragover");if(e.dataTransfer.files.length){byId("cover-file").files=e.dataTransfer.files;byId("cover-file").dispatchEvent(new Event("change",{bubbles:true}));}});
const observer=new MutationObserver(()=>refreshContext());for(const id of ["results","sync-panel","sources","report"])observer.observe(byId(id),{attributes:true,attributeFilter:["class","hidden"]});
byId("fields").addEventListener("input",refreshContext);byId("sync-fields").addEventListener("input",refreshContext);
setVariant(location.hash.slice(1)||"workspace");
