(function(){
  const path = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('nav a[data-page]').forEach(a=>{
    if(a.getAttribute('data-page')===path){a.setAttribute('aria-current','page');}
  });

  async function loadJSON(url){
    const res = await fetch(url,{cache:'no-store'});
    if(!res.ok) throw new Error('Failed '+url);
    return await res.json();
  }

  // last_updated injection
  (async ()=>{
    const el = document.querySelector('[data-last-updated-from]');
    if(!el) return;
    try{
      const file = el.getAttribute('data-last-updated-from');
      const data = await loadJSON(file);
      if(data && data.last_updated) el.textContent = data.last_updated;
    }catch(_e){}
  })();

  // updates search + reserved dropdown
  (()=>{
    const list = document.getElementById('updatesList');
    if(!list) return;
    const search = document.getElementById('updatesSearch');
    const dropdown = document.getElementById('updatesCategory');
    const norm = s => (s||'').toLowerCase().trim();
    const apply = ()=>{
      const q = norm(search?.value);
      const cat = dropdown ? dropdown.value : 'all';
      Array.from(list.querySelectorAll('.update')).forEach(item=>{
        const text = norm(item.textContent);
        const tags = norm(item.getAttribute('data-tags'));
        const hitQ = !q || text.includes(q) || tags.includes(q);
        const hitCat = (cat==='all') || tags.split(',').map(t=>t.trim()).includes(cat);
        item.classList.toggle('hidden', !(hitQ && hitCat));
      });
    };
    if(search) search.addEventListener('input', apply);
    if(dropdown) dropdown.addEventListener('change', apply);
  })();

  // Charts (market page only)
  function svgEl(name, attrs={}){
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
    return el;
  }
  const fmtB = v => (v===null||v===undefined) ? '—' : ('$'+Math.round(v).toLocaleString()+'B');

  function renderLine(container, labels, values, aria){
    const w=900,h=320,p={l:54,r:16,t:20,b:46};
    const yMin=Math.min(...values)*0.95, yMax=Math.max(...values)*1.05;
    const sx=i=>p.l + (i/(labels.length-1))*(w-p.l-p.r);
    const sy=y=>p.t + (1-(y-yMin)/(yMax-yMin))*(h-p.t-p.b);

    const svg=svgEl('svg',{viewBox:`0 0 ${w} ${h}`, role:'img','aria-label':aria});
    svg.appendChild(svgEl('line',{x1:p.l,y1:p.t,x2:p.l,y2:h-p.b,stroke:'rgba(168,179,199,.5)'}));
    svg.appendChild(svgEl('line',{x1:p.l,y1:h-p.b,x2:w-p.r,y2:h-p.b,stroke:'rgba(168,179,199,.5)'}));

    for(let i=0;i<=4;i++){
      const yv=yMin+(i/4)*(yMax-yMin), yy=sy(yv);
      svg.appendChild(svgEl('line',{x1:p.l,y1:yy,x2:w-p.r,y2:yy,stroke:'rgba(34,48,77,.45)'}));
      const t=svgEl('text',{x:p.l-8,y:yy+4,fill:'rgba(168,179,199,.95)','text-anchor':'end','font-size':'12'});
      t.textContent=fmtB(yv); svg.appendChild(t);
    }
    labels.forEach((lab,i)=>{
      const t=svgEl('text',{x:sx(i),y:h-18,fill:'rgba(168,179,199,.95)','text-anchor':'middle','font-size':'12'});
      t.textContent=lab; svg.appendChild(t);
    });
    let d=''; values.forEach((v,i)=>{d += (i===0?`M ${sx(i)} ${sy(v)}`:` L ${sx(i)} ${sy(v)}`);});
    svg.appendChild(svgEl('path',{d,fill:'none',stroke:'rgba(77,163,255,.95)','stroke-width':'2.5'}));
    values.forEach((v,i)=>svg.appendChild(svgEl('circle',{cx:sx(i),cy:sy(v),r:4.5,fill:'rgba(77,163,255,.95)'})));

    container.innerHTML=''; container.appendChild(svg);
  }

  function renderStacked(container, rows, legend, aria){
    const w=900,h=340,p={l:170,r:18,t:20,b:32};
    const totals=rows.map(r=>r.parts.reduce((a,p)=>a+p.value,0));
    const maxT=Math.max(...totals)*1.1;
    const svg=svgEl('svg',{viewBox:`0 0 ${w} ${h}`, role:'img','aria-label':aria});
    const rowH=(h-p.t-p.b)/rows.length;
    rows.forEach((r,idx)=>{
      const y=p.t+idx*rowH+rowH*0.18, barH=rowH*0.64;
      const lab=svgEl('text',{x:p.l-10,y:y+barH*0.72,fill:'rgba(168,179,199,.95)','text-anchor':'end','font-size':'12'});
      lab.textContent=r.label; svg.appendChild(lab);
      let x=p.l;
      r.parts.forEach((pt,i)=>{
        const bw=(pt.value/maxT)*(w-p.l-p.r);
        svg.appendChild(svgEl('rect',{x,y,width:Math.max(0,bw),height:barH,fill:`rgba(77,163,255,${0.25+0.18*i})`,stroke:'rgba(34,48,77,.55)'}));
        x+=bw;
      });
      const t=svgEl('text',{x:p.l+(totals[idx]/maxT)*(w-p.l-p.r)+8,y:y+barH*0.72,fill:'rgba(230,237,247,.92)','text-anchor':'start','font-size':'12'});
      t.textContent=fmtB(totals[idx]); svg.appendChild(t);
    });
    let lx=p.l, ly=h-10;
    legend.forEach((name,i)=>{
      svg.appendChild(svgEl('rect',{x:lx,y:ly-10,width:12,height:12,fill:`rgba(77,163,255,${0.25+0.18*i})`,stroke:'rgba(34,48,77,.55)'}));
      const t=svgEl('text',{x:lx+18,y:ly,fill:'rgba(168,179,199,.95)','text-anchor':'start','font-size':'12'});
      t.textContent=name; svg.appendChild(t);
      lx += 18 + (name.length*7) + 18;
    });
    container.innerHTML=''; container.appendChild(svg);
  }

  (async ()=>{
    const root=document.getElementById('marketCharts');
    if(!root) return;
    try{
      const data=await loadJSON('../data/market.json');
      const totals=(data.global_estimates||[]).slice(-5);
      renderLine(
        document.getElementById('chartMarketSize'),
        totals.map(d=>String(d.year)),
        totals.map(d=>d.value_usd_billion),
        'Global space economy estimate (Space Foundation) over time'
      );

      const gvc=(data.gov_vs_commercial||[]).slice(-3);
      renderStacked(
        document.getElementById('chartGovCommercial'),
        gvc.map(d=>({label:String(d.year),parts:[{value:d.commercial_usd_billion},{value:d.government_usd_billion}]})),
        ['Commercial','Government'],
        'Commercial vs Government (Space Foundation)'
      );

      const sub=data.commercial_subsectors_2023;
      if(sub){
        renderStacked(
          document.getElementById('chartSegments'),
          [{label:'2023 Commercial (selected)',parts:[{value:sub.pnt_usd_billion},{value:Math.max(0,sub.total_commercial_usd_billion-sub.pnt_usd_billion)}]}],
          ['PNT','Other commercial'],
          'Selected commercial subsectors in 2023 (Space Foundation)'
        );
      }
    }catch(_e){}
  })();
})();
