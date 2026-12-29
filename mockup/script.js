const demoHistory = [];
let demoPrefs = {};
const demoCopies = new Map();
const demoItems = demoBooks.map(({title,authors},i) => {
    const id = String(27+i);
    const current = {...demoRecord.current, "Tytuł":title, "Autorzy":authors};
    const image = document.createElement("canvas");
    image.width = [480,1000,800,540,720,400][i];
    image.height = image.width*1.5;
    const ctx = image.getContext("2d");
    ctx.scale(image.width/400,image.width/400);
    ctx.fillStyle = ["#af5638","#7e384d","#144f60","#434369","#8e5c27","#195552"][i];
    ctx.fillRect(0,0,400,600);
    ctx.fillStyle = "#ffebba";
    ctx.beginPath();
    ctx.arc(200,340,125,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "#14242f";
    for (let j=0;j<9;j++) ctx.fillRect(0,310+j*22,400,j*2+1);
    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "bold 36px Georgia";
    ctx.fillText(title,200,112,360);
    ctx.font = "22px Georgia";
    ctx.fillText(authors,200,550,340);
    return {current,id,uuid:"demo-"+id, revision:"demo-"+id,
        cover: i===5 ? "" : i ? image.toDataURL("image/jpeg").split(",")[1] : demoRecord.cover};
});
const demoPath = i => demoRoot+"\\"+demoBooks[i].title+" ("+(27+i)+")";
function demoRecordAt(path) {
    return demoItems.find((book,i)=>path?.startsWith(demoPath(i))) || demoItems[0];
}
function demoImage(data) {
    const image = new Image();
    image.src = "data:image/"+(data.startsWith("/9j/")?"jpeg":"webp")+";base64,"+data;
    return image.decode().then(()=>image);
}
async function demoJpeg(base64,keepSize) {
    const image = await demoImage(base64);
    const scale = keepSize ? 1 : Math.min(1,1650/image.width,2200/image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(image.width*scale);
    canvas.height = Math.floor(image.height*scale);
    const context = canvas.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.95).split(",")[1];
}
async function demoReport() {
    const counts = {};
    const items = await Promise.all(demoItems.map(async (book,i)=>{
        const cur = book.current;
        const issues = Object.keys(cur).filter(k=>!cur[k]);
        const image = book.cover ? await demoImage(book.cover) : null;
        if (!image) issues.push("cover_missing");
        else if (image.height < 1000) issues.push("cover_low");
        for (const k of issues) counts[k] = (counts[k]||0)+1;
        return {title:cur["Tytuł"],authors:cur.Autorzy,folder:demoPath(i),issues,
            cover:image ? [image.width,image.height,Math.floor(book.cover.length*.75)] : null,
            complete:!!image && !!cur.Wydawca, isbn:""};
    }));
    return demoResponse({items,counts,complete:items.filter(b=>b.complete).length,books:items,
        scanned:items.length,errors:[],library_root:demoRoot});
}
