const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=p=>fetch(p).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}),norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').toLowerCase();
let englishPages={},englishToc=[],englishBodyLast=0,englishBlankSourcePages=[];
let catalog,tocs={},progresses={},book=null,current=1,opened=new Set([1]),loading=0,searchSerial=0,obs;
const code=n=>`M${String(n).padStart(2,'0')}`,target=(id,n=current)=>`#cuon-${n}/${id}`,sourceUrl=(kind,n,b=current)=>{
 if(b===4&&kind==='body'){
  const [part,offset]=n<=73?[1,0]:n<=165?[2,73]:[3,165];
  return `source/M04/body-part-${part}.pdf#page=${n-offset}`;
 }
 return `source/${code(b)}/${kind}.pdf#page=${n}`;
};
const available=n=>catalog.some(b=>b.number===n&&b.source==='available');
function appendixLink(n){
 if(n!==3&&n!==4)return '';
 const label=englishOnly?(n===3?'Appendix · Materiality tables':'Appendix · Mentality tables'):
   (n===3?'Phụ lục · Bảng sắc pháp':'Phụ lục · Bảng danh pháp');
 return `<a href="${target('appendix',n)}">${label}</a>`;
}
function paliTable(table,terms){
 const word='[\\p{L}\\p{M}]';
 const escapePattern=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const phrases=Object.keys(terms).sort((a,b)=>b.length-a.length).map(escapePattern).join('|');
 const pattern=new RegExp(`(?<!${word})(?:${phrases})(?!${word})`,'giu');
 const gloss=text=>{
  // These short labels name sense objects only when they stand on their own.
  const sense=text.match(/^(\d+\. )?(Sắc|Pháp|Xúc)$/u);
  if(table.caption==='Tóm lược sáu nhóm'&&sense){
   return (sense[1]||'')+({Sắc:'rūpārammaṇa',Pháp:'dhammārammaṇa',Xúc:'phoṭṭhabbārammaṇa'}[sense[2]])+'/'+sense[2].toLowerCase();
  }
  return text.replace(pattern,(term,offset)=>{
   const key=term.toLowerCase();
   if((key==='từ'&&offset!==0)||(key==='thọ'&&/^ mạng\b/u.test(text.slice(offset+term.length))))return term;
   return terms[key]+'/'+key;
  });
 };
 return {caption:gloss(table.caption),headers:table.headers.map(gloss),rows:table.rows.map(row=>row.map(gloss))};
}
async function renderAppendix(n,serial,pali=false){
 const [source,english,terms]=await Promise.all([
  get(`data/${code(n)}.json`),
  readingLanguage==='vi'?null:loadEnglishVolume(n),
  pali?get('data/pali-appendix.json'):null
 ]);
 if(serial!==loading)return;
 current=n;
 if(englishOnly)englishBookNav(english);
 else {opened=new Set([n]);nav();}
 const heading=englishOnly?(n===3?'Materiality tables':'Mentality tables'):
  (n===3?'Bảng sắc pháp':'Bảng danh pháp');
 const label=englishOnly?`Volume ${n} · Appendix`:`Cuốn ${n} · Phụ lục`;
 const description=englishOnly?'Tables collected from the main text. Each entry links to its context and the original Burmese PDF.':
  'Các bảng trích từ chính văn. Mỗi mục có liên kết về đoạn đọc và trang PDF Miến tương ứng.';
 const tables=source.pages.flatMap(p=>p.paragraphs.filter(s=>s.table).map(s=>({p,s})));
 const entries=tables.map(({p,s})=>{
  const en=english?.pages[p.id]?.paragraphs[s.id];
  const table=pali?paliTable(s.table,terms):s.table;
  const printed=esc(p.printed);
  const sourceLink=`<a href="${sourceUrl(p.kind,p.pdf,n)}" target="_blank" rel="noopener">${englishOnly?'Burmese PDF':'PDF nguyên tác'}</a>`;
  const passageLink=`<a href="${target(s.id,n)}">${englishOnly?'Read in context':'Đọc trong chính văn'}</a>`;
  return `<section class="appendix-entry" id="appendix-${s.id}"><h2>${englishOnly?'Burmese page':'Miến'} ${printed} · ${esc(englishOnly?en?.split('\n')[0]||s.table.caption:s.table.caption)}</h2><div class="booktools">${passageLink}${sourceLink}</div>${pali||!englishOnly?`<div lang="vi">${materialTable(table)}</div>`:''}${en&&!pali?`<div lang="en">${englishParagraphContent(s,en)}</div>`:''}</section>`;
 }).join('');
 const editionLinks=`<div class="booktools"><a href="${target('appendix',n)}"${pali?'':' aria-current="page"'}>${englishOnly?'Standard tables':'Bảng hiện có'}</a><a href="${target('appendix-pali',n)}"${pali?' aria-current="page"':''}>Pāli/Việt</a></div>`;
 const detail=pali?'<p>Thuật ngữ trình bày theo dạng <b>anattā/vô ngã</b>. Số, ký hiệu và phần diễn giải tiếng Việt giữ theo bảng hiện có.</p>':'';
 $('#main').innerHTML=`<div class="eyebrow">${label}</div><h1>${heading}${pali?' · Pāli/Việt':''}</h1>${editionLinks}<p>${description}</p>${detail}${entries}`;
 window.scrollTo(0,0);
}
function tocTree(n){let h='',group=false;(tocs[n]||[]).forEach(t=>{if(t.level===0){if(group)h+='</details>';h+=`<details class="chapter" open><summary>${esc(t.title)}</summary>`;group=true}h+=`<a class="level${t.level}" href="${target(t.target,n)}" data-target="${t.target}"><span class="pnum">${esc(t.printed)}</span>${esc(t.title)}</a>`});return h+(group?'</details>':'')}
function nav(){$('#tree').innerHTML=catalog.map(b=>`<details data-book="${b.number}" ${opened.has(b.number)?'open':''}><summary>Cuốn ${b.number}${b.title?' · '+esc(b.title):''}</summary><a href="#cuon-${b.number}">Mở cuốn ${b.number}${b.source==='missing'?' — Chưa có nguồn':''}</a>${b.source==='available'?`<a href="${target(code(b.number)+(b.number>=4?'-front-P001':'-cover-P001'),b.number)}">Bìa & thông tin đầu sách</a><a href="${target('toc',b.number)}">Mục lục đầy đủ</a>`+appendixLink(b.number)+tocTree(b.number)+`<a href="${target('index',b.number)}">Chỉ mục${progresses[b.number]?.index_pages?' đã dịch':' — Chưa dịch'}</a>`:''}</details>`).join('');$('#tree').querySelectorAll('details[data-book]').forEach(el=>el.addEventListener('toggle',()=>{const n=+el.dataset.book;el.open?opened.add(n):opened.delete(n)}));markActive()}
function markActive(id){$('#tree').querySelectorAll('a').forEach(a=>a.classList.toggle('active',a.dataset.target===(id||location.hash.split('/')[1])))}
function overview(){$('#main').innerHTML=`<div class="eyebrow">Pa-Auk Tawya Sayadaw · Nibbānagāminipaṭipadā</div><h1>Pháp Hành đưa đến Niết bàn</h1><div class="lead">Bộ Mini 9 cuốn · Pháp hành đưa đến Niết-bàn (bản lược)</div><p>Một không gian đọc và đối chiếu nguyên tác Miến. Mở một cuốn để xem mục lục, đọc liên tục và tra cứu Việt–Pāli.</p><div class="notice">Cuốn 1 đã dịch đủ. Cuốn 2 ${progresses[2].volume_complete?"đã dịch đủ chính văn và chỉ mục":`đã có bìa, đầu sách, toàn bộ mục lục và chính văn 1–${progresses[2].body_last}`}. Bản dịch đang biên tập, có các chỗ [CHƯA XÁC MINH], chưa được thẩm định độc lập.</div><button onclick="location.hash='#cuon-3'">Mở Cuốn 3 →</button><div class="cards">${catalog.map(b=>`<a class="card" href="#cuon-${b.number}"><b>Cuốn ${b.number}</b><small>${b.title?esc(b.title):'Chưa có nguồn'}</small><small>${b.source==='available'?`${progresses[b.number].complete_content_pages} trang nội dung${progresses[b.number].index_pages?' + '+progresses[b.number].index_pages+' trang chỉ mục':''} đã tự đối chiếu`:'Chưa dịch'}</small></a>`).join('')}</div><footer>Vị trí đọc được lưu trên thiết bị này.</footer>`}
function materialTable(table){return `<div class="tablewrap"><table><caption>${esc(table.caption)}</caption><thead><tr>${table.headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
function readingParagraph(text){
 const {content,block}=readerFormat.paragraph(text??'',esc);
 const attributes=block?' class="pali-quote" lang="pi-Latn"':text?.includes('[CHƯA XÁC MINH')?' class="issue"':'';
 return '<p'+attributes+'>'+content+'</p>';
}
function paragraphHtml(s){
 if(s.id===editorialRecords.blankPage+'-S01')return '<div id="'+esc(s.id)+'"></div>';
 const content=s.table ? materialTable(s.table) : readingParagraph(s.text);
 return `<div id="${esc(s.id)}" class="feedback-paragraph"><div class="feedback-text">${content}</div></div>`;
}
function pageHtml(p){const translation=readingLanguage==='bi'?englishPages[p.id]:null;const kindName={cover:'Bìa',front:'Đầu sách',intro:'Lời dẫn',index:'Chỉ mục',body:'Chính văn'}[p.kind];return `<article id="${p.id}" data-page="${p.id}" data-kind="${esc(p.kind)}" data-printed="${esc(p.printed)}" data-pdf="${esc(p.pdf)}"><div class="sourcebar"><span>Mini — Cuốn ${current} — ${p.kind==='cover'?'Bìa ảnh rời · không có số PDF':`Miến ${esc(p.printed)} — PDF nguồn ${p.pdf} (${p.kind}.pdf)`} · ${kindName}</span><button data-source="${p.kind}" data-pdf="${p.pdf}">Đối chiếu nguyên tác</button></div> ${translation?`<div class="language-pair language-headings"><h2 lang="vi">${esc(p.title)}</h2><h2 lang="en">${esc(translation.title)}</h2></div>`+translatedParagraphs(p,translation):`<h2>${esc(p.title)}</h2>`+p.paragraphs.map(paragraphHtml).join('')}${p.notes?.length&&!editorialRecords.isEditorialNote(p)?`<div class="notes"><b>Ghi chú biên tập / người dịch</b>${p.notes.map(n=>`<p>${esc(n)}</p>`).join('')}</div>`:''}</article>`}
function renderBook(){const b=catalog.find(b=>b.number===current),p=progresses[current],kinds=current===1?['body','front','intro','index']:['body','front','index'];const sourceParts=current===4?[[74,'74–165'],[166,'166–248']].map(([page,range])=>`<a href="${sourceUrl('body',page)}" target="_blank" rel="noopener">PDF chính văn ${range}</a>`).join(''):'';$('#main').innerHTML=`<div class="eyebrow">Cuốn ${current} · Nguồn riêng · Bản lược</div><h1>${esc(b.title)}</h1><div class="booktools"><a href="${target('toc')}">Mục lục</a>${kinds.map(k=>`<a href="${sourceUrl(k,1)}" target="_blank" rel="noopener">PDF ${({body:'chính văn',front:'đầu sách',intro:'lời dẫn',index:'chỉ mục'})[k]}${current===4&&k==='body'?' 1–73':''}</a>`).join('')}${sourceParts}${appendixLink(current)}</div><div class="notice">Bản dịch đang biên tập, đã tự đối chiếu ảnh nguyên tác, chưa được chủ dự án duyệt hoặc thẩm định độc lập. Các nghi vấn được ghi tại chỗ. Bôi chọn chữ hoặc bấm vào một đoạn để hiện nút <strong>Góp ý đoạn vừa chọn</strong>. <button type="button" data-open-feedback>Góp ý chung</button> <a href="/gop-y.html">Hướng dẫn và tra cứu</a></div>${readingLanguage==='bi'&&current<=9?'<p class="notice">Bản Anh đến trang Miến '+englishBodyLast+' · English through Burmese page '+englishBodyLast+(englishBlankSourcePages.includes(englishBodyLast+1)?' · Trang '+(englishBodyLast+1)+' chỉ có đầu trang / running header only':'')+(current===3?' · Chỉ mục đến Miến 197 / Index through Burmese page 197 · <a href="'+volumeThreeLastPage+'">Trang 180 · Bốn oai nghi</a><br>Bản Anh Miến 76–180 đang biên tập. Đã rà cấu trúc sáu bảng trang 84–89 theo ảnh Miến. Trang 90–115 vẫn đang chờ đối chiếu đầy đủ với nguyên bản.':'')+'</p>':''}${book.pages.map(pageHtml).join('')}<div class="notice">${p.volume_complete?`Cuốn ${current} đã dịch đủ chính văn và ${p.index_pages} trang chỉ mục. Còn nghi vấn biên tập.`:p.next_body==null?`Đã dịch hết chính văn. Phần tiếp theo: ${esc(p.next)}`:`Phần tiếp theo: chính văn Miến ${p.next_body} trở đi — Chưa dịch.`}</div><footer>Số trang PDF được phân biệt theo từng tệp. Nguồn dẫn kinh/chú giải giữ theo nguyên tác, chưa xác minh ấn bản ngoài.</footer>`;bindSources();observe()}
function bindSources(){document.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>openSource(b.dataset.source,+b.dataset.pdf))}
function openSource(kind,n){if(kind==='cover'){$('#source-title').textContent=`${englishOnly?'Volume '+current+' · Front and back covers':'Cuốn '+current+' · Bìa trước và bìa sau'}`;$('#source-body').innerHTML=`<img alt="${englishOnly?'Original Burmese cover, Volume ':'Bìa nguyên tác Cuốn '}${current}" src="source/${code(current)}/cover.jpg">`;$('#source').showModal();return}$('#source-title').textContent=`Mini · ${englishOnly?'Volume':'Cuốn'} ${current} · ${kind}.pdf · PDF ${n}`;const p=progresses[current],hasImage=(kind==='intro'||kind==='front'&&(current<4||n<=p.frontmatter_pages))||(kind==='body'&&n<=p.body_last)||(kind==='index'&&n<=p.index_pages);$('#source-body').innerHTML=`<p><a href="${sourceUrl(kind,n)}" target="_blank" rel="noopener">${englishOnly?'Open source PDF — page':'Mở PDF nguồn — trang'} ${n}</a></p>${hasImage?`<img alt="${englishOnly?'Burmese original':'Hình nguyên tác Miến'}, ${kind}, PDF ${n}" src="source/${code(current)}/${kind}-${n}.webp">`:`<iframe title="PDF nguyên tác" src="${sourceUrl(kind,n)}"></iframe>`}`;$('#source').showModal()}
function observe(){obs?.disconnect();const b=current;obs=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){localStorage.setItem('mini-position',target(e.target.id,b));markActive(e.target.id)}}),{rootMargin:'-85px 0px -60% 0px'});document.querySelectorAll('[data-page]').forEach(e=>obs.observe(e))}
async function appendEditorialRecords(volume, serial, source = null, englishPage = null){
 const data=source||(book?.pages[0].id.startsWith(code(volume)+'-')?book:await get('data/'+code(volume)+'.json'));
 if(serial!==loading)return;
 if(!englishPage&&volume===1&&readingLanguage==='bi'){
  englishPage=(await loadEnglishVolume(volume)).pages[editorialRecords.blankPage];
  if(serial!==loading)return;
 }
 $('#main').insertAdjacentHTML('beforeend',editorialRecords.miniRecords(data.pages,englishPage,readingLanguage,esc,id=>target(id,volume)));
}
function records(serial){const b=available(current)?current:1,p=progresses[b];$('#main').innerHTML=`<div class="eyebrow">Hồ sơ biên tập</div><h1>Tiến độ & nguồn · Cuốn ${b}</h1><div class="metadata"><table><tr><th>Hạng mục</th><th>Trạng thái</th></tr><tr><td>Đã dịch đủ đơn vị nghĩa</td><td>${p.complete_content_pages} trang nội dung</td></tr><tr><td>Đã mở ảnh đối chiếu lượt riêng</td><td>${p.self_checked_image_pages} trang nội dung</td></tr><tr><td>Đã tích hợp</td><td>${p.integrated_content_pages} trang</td></tr><tr><td>Đầu sách và mục lục</td><td>${b===3?'7 trang PDF; bìa rời tính riêng; ':b===2?'6 trang PDF; bìa rời tính riêng; ':''}${tocs[b].length} dòng mục lục</td></tr><tr><td>Chỉ mục đã dịch</td><td>${p.index_pages} trang</td></tr><tr><td>Phiên bản phục vụ</td><td>${p.version}</td></tr><tr><td>Chủ dự án duyệt / thẩm định độc lập</td><td>Chưa</td></tr></table><p>${b===9?'Nguồn Cuốn 9: đầu sách và mục lục 10 trang PDF, chính văn Miến 1–209, chỉ mục Miến 210–219 trong PDF riêng.':b===8?'Nguồn Cuốn 8: đầu sách và mục lục 11 trang PDF, chính văn Miến 1–184, chỉ mục trong PDF riêng.':b===7?'Nguồn Cuốn 7: đầu sách 6 trang PDF, chính văn Miến 1–156, chỉ mục Miến 157–163 trong PDF riêng.':b===6?'Nguồn Cuốn 6: đầu sách 8 trang PDF, chính văn Miến 1–173, chỉ mục Miến 174–181 trong PDF riêng.':b===5?'Nguồn Cuốn 5: đầu sách 9 trang PDF, chính văn 197 trang và chỉ mục 10 trang. Mục lục đang dịch.':b===4?'Nguồn Cuốn 4: đầu sách 10 trang PDF, chính văn 248 trang, chỉ mục 11 trang.':b===3?'Nguồn Cuốn 3: đầu sách 7 trang PDF, chính văn 188 trang PDF, chỉ mục riêng 9 trang.':b===2?'Nguồn Cuốn 2: đầu sách 6 trang PDF, chính văn 137 trang PDF (trang56 và137 chỉ có đầu trang), chỉ mục riêng 6 trang (số in137–142). Không có lời dẫn riêng trong PDF đầu sách. Các nghi vấn còn mở được ghi tại từng trang; chưa coi là đã thẩm định độc lập.':'Nguồn Cuốn 1: đầu sách7trang, lời dẫn3trang, chính văn181trangPDF; trang140và181 không có nội dung; chỉ mục7trang.'}</p><p>${esc(p.next)}</p><p>Tầng mục lục phụ phục vụ điều hướng do biên tập. Chưa xác minh độc lập ấn bản ngoài hoặc thông tin lần in.</p></div>`;window.scrollTo(0,0);return appendEditorialRecords(b,serial)}
async function route(){const serial=++loading;searchSerial++;obs?.disconnect();const appendix=location.hash.match(/^#cuon-([34])\/appendix(-pali)?$/);if(appendix){document.body.classList.remove('menu');return renderAppendix(Number(appendix[1]),serial,Boolean(appendix[2]));}if(englishOnly)return englishRoute(serial);const hash=location.hash||'#overview';document.body.classList.remove('menu');if(hash==='#overview'){overview();window.scrollTo(0,0);return}if(hash==='#records')return records(serial);const m=hash.match(/^#cuon-(\d+)(?:\/(.*))?$/);if(!m)return;current=+m[1];opened=new Set([current]);nav();if(!available(current)){book=null;$('#main').innerHTML=`<div class="eyebrow">Bộ Mini · Cuốn ${current}</div><h1>Cuốn ${current}</h1><p>Chưa có nguồn. Chưa dịch.</p>`;window.scrollTo(0,0);return}if(!book||book.pages[0].id.split('-')[0]!==code(current)){book=await get(`data/${code(current)}.json`)}if(readingLanguage==='bi'&&current<=9)await loadEnglishVolume(current).then(d=>{englishPages=d.pages;englishToc=d.toc;englishBodyLast=d.bodyLast;englishBlankSourcePages=d.blankSourcePages||[]});if(serial!==loading)return;const toc=tocs[current],id=m[2];if(id==='toc'){const bilingualToc=current>=4&&readingLanguage==='bi';$('#main').innerHTML=`<div class="eyebrow">Cuốn ${current} · Mātikā</div><h1>Mục lục</h1><p class="metadata">Số trang in Miến giữ theo nguyên tác. Tầng phụ do biên tập. Mục chưa dịch mở thông báo và đúng trang PDF nguồn; dòng không in số trang giữ nhãn “không ghi”.</p>${current===7&&!progresses[current].toc_complete?'<p class="notice">Đã dịch trang đầu của mục lục. <a href="source/M07/front.pdf#page=3">Xem mục lục Miến</a>.</p>':''}<table><thead><tr><th>${bilingualToc?'Đề mục tiếng Việt':'Đề mục'}</th>${bilingualToc?'<th lang="en">English heading</th>':''}<th>Trang Miến</th></tr></thead><tbody>${toc.map((t,i)=>`<tr><td style="padding-left:${10+t.level*18}px"><a href="${target(t.target)}">${esc(t.title)}</a></td>${bilingualToc?`<td lang="en"><a href="${target(t.target)}">${esc(englishToc[i]?.title)}</a></td>`: ''}<td>${esc(t.printed)}</td></tr>`).join('')}</tbody></table>`;window.scrollTo(0,0);return}if(id==='index'&&book.pages.some(p=>p.kind==='index')){renderBook();document.getElementById(`${code(current)}-index-P${current===9?"002":"001"}`)?.scrollIntoView({behavior:'instant',block:'start'});return}if(readingLanguage==='bi'&&id?.endsWith('-en')&&englishPages[id.replace(/-S\d+-en$/,'')]){renderBook();searchHighlight.locate(document.getElementById(id))?.scrollIntoView({behavior:'instant',block:'start'});return}if(id&&!book.pages.some(p=>id===p.id||p.paragraphs.some(s=>s.id===id))){const t=toc.find(t=>t.target===id),kind=id==='index'?'index':(t?.kind||id.match(/^M\d+-([a-z]+)-P/)?.[1]||'body'),n=id==='index'?1:(t?t.pdf:Number(id.match(/P(\d+)/)?.[1])||null);$('#main').innerHTML=`<div class="eyebrow">Cuốn ${current} · ${kind==='index'?'Chỉ mục':'Miến '+esc(t?.printed||n||'chưa xác định')}</div><h1>${esc(t?.title||(kind==='index'?'Chỉ mục':'Nội dung'))}</h1><p>Chưa dịch.</p>${n?`<button data-source="${kind}" data-pdf="${n}">Mở đúng trang nguyên tác</button>`:`<p>[CHƯA XÁC MINH] Dòng mục lục không ghi số trang. Chưa xác định vị trí chính văn.</p><button data-source="front" data-pdf="${t?.source_toc_pdf||6}">Xem dòng mục lục nguyên tác</button>`}`;bindSources();window.scrollTo(0,0);return}renderBook();if(id)searchHighlight.locate(document.getElementById(id))?.scrollIntoView({behavior:'instant',block:'start'});else window.scrollTo(0,0);markActive(id)}
async function search() {
  const serial = ++searchSerial;
  const query = norm($('#search').value.trim());
  const results = $('#results');
  if (!query) {
    results.textContent = '';
    return;
  }
  if (!catalog) return;

  const volumes = $('#scope').value === 'all'
    ? catalog.filter(b => b.source === 'available').map(b => b.number)
    : [current].filter(available);
  const useEnglish = readingLanguage !== 'vi';
  results.textContent = englishOnly ? 'Searching…' : 'Đang tìm…';

  try {
    const found = [];
    for (const n of volumes) {
      if (!englishOnly) {
        const data = book?.pages[0]?.id.startsWith(code(n) + '-') ? book : await get('data/' + code(n) + '.json');
        if (serial !== searchSerial) return;
        for (const page of data.pages) {
          for (const paragraph of page.paragraphs) {
            if (paragraph.id!==editorialRecords.blankPage+'-S01' && norm(paragraph.text).includes(query)) {
              found.push({ n, id: paragraph.id, title: page.title, text: paragraph.text, lang: 'vi' });
            }
          }
        }
        for (const entry of tocs[n]) {
          if (norm(entry.title).includes(query)) {
            found.push({ n, id: entry.target, title: entry.title, text: 'Mục lục', lang: 'vi' });
          }
        }
      }
      if (useEnglish) {
        const data = await loadEnglishVolume(n);
        if (serial !== searchSerial) return;
        for (const page of Object.values(data.pages)) {
          for (const [id, text] of Object.entries(page.paragraphs)) {
            if (id!==editorialRecords.blankPage+'-S01' && norm(page.title + ' ' + text).includes(query)) {
              found.push({ n, id: id + '-en', title: page.title, text, lang: 'en' });
            }
          }
        }
      }
    }
    const summary = found.length
      ? found.length + (englishOnly ? ' results' : ' kết quả')
      : (englishOnly ? 'No matches found.' : 'Không tìm thấy kết quả.');
    results.dataset.searchQuery = query;
    results.innerHTML = '<small>' + summary + '</small>' + found.slice(0, 70).map(result => {
      const volume = englishOnly ? 'Volume ' : 'Cuốn ';
      const edition = readingLanguage === 'bi' ? (result.lang === 'en' ? ' · English' : ' · Việt') : '';
      return '<a href="' + esc(target(result.id, result.n)) + '" lang="' + result.lang + '">' +
        searchHighlight.snippet(result.title, query, result.title.length, esc) + '<small>' + volume + result.n + edition + '</small><small>' +
        searchHighlight.snippet(result.text, query, 190, esc) + '</small></a>';
    }).join('');
  } catch {
    if (serial === searchSerial) results.textContent = englishOnly
      ? 'Search could not load. Please try again.' : 'Không tải được kết quả. Vui lòng thử lại.';
  }
}
$('#menu').onclick=()=>document.body.classList.toggle('menu');$('#resume').onclick=()=>{location.hash=englishOnly?(localStorage.getItem('mini-position-en')||'#cuon-1/M01-cover-P001'):(localStorage.getItem('mini-position')||'#cuon-1')};$('#records').onclick=()=>location.hash='#records';$('#collapse').onclick=()=>{if(englishOnly){$('#tree').querySelectorAll('details').forEach(d=>d.open=false);return}opened.clear();nav();$('#tree').querySelectorAll('details').forEach(d=>d.open=false)};$('#expand').onclick=()=>{if(englishOnly){$('#tree').querySelectorAll('details').forEach(d=>d.open=true);return}opened=new Set(catalog.map(b=>b.number));nav();$('#tree').querySelectorAll('details').forEach(d=>d.open=true)};$('#closeSource').onclick=()=>$('#source').close();let searchTimer;
$('#search').oninput=()=>{searchSerial++;clearTimeout(searchTimer);searchTimer=setTimeout(search,180)};
$('#scope').onchange=()=>{clearTimeout(searchTimer);search()};window.addEventListener('hashchange',route);
Promise.all(['catalog','toc','progress','toc-M02','progress-M02','toc-M03','progress-M03','toc-M04','progress-M04','toc-M05','progress-M05','toc-M06','progress-M06','toc-M07','progress-M07','toc-M08','progress-M08','toc-M09','progress-M09'].map(n=>get(`data/${n}.json`))).then(([c,t,p,t2,p2,t3,p3,t4,p4,t5,p5,t6,p6,t7,p7,t8,p8,t9,p9])=>{catalog=c;tocs={1:t,2:t2,3:t3,4:t4,5:t5,6:t6,7:t7,8:t8,9:t9};progresses={1:p,2:p2,3:p3,4:p4,5:p5,6:p6,7:p7,8:p8,9:p9};if(!englishOnly)nav();return route().then(()=>{if($('#search').value.trim())search()})}).catch(e=>$('#main').textContent=(englishOnly?'Could not load the reading data: ':'Không tải được dữ liệu: ')+e.message);


