"use strict";

const byId = (id) => document.getElementById(id);
const counts = new Intl.NumberFormat("en-CA");
const shortDate = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });
const outcomes = [
  { key: "ok", label: "No anomaly" }, { key: "anomaly", label: "Anomaly" },
  { key: "confirmed", label: "Confirmed by OONI" }, { key: "failure", label: "Failed test" },
];
const count = (row) => outcomes.reduce((total, outcome) => total + row[outcome.key], 0);
let activeCase;
let library = [];
let rows = [];
let selected = 0;
let second, otherRows = [];
const network = () => byId("network").value;
const otherNetwork = () => byId("other-network").value;
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + "%" : "—";
const netLabel = n => !n ? "All networks" : n === "0" ? "Unlisted network" : "AS" + n;
const seriesLabel = (c,n) => [c.domain,c.country,netLabel(n)].join(" · ");

function sourceURL(c,n,since=c.since,until=c.until) {
  const url = new URL(explorerURL(c.domain,c.code,since,until));
  if (n && n !== "0") url.searchParams.set("probe_asn","AS"+n);
  return url.toString();
}

function series(c,n) {
  const days = new Map(c.rows.map(row => [row.date,row]));
  const result = [];
  for (let day=activeCase.since;day<activeCase.until;day=nextDay(day)) {
    const values = n ? c.networks[n][day] : null;
    const row = {date:day,ok:0,anomaly:0,confirmed:0,failure:0,outside:day<c.since || day>=c.until};
    if (values) outcomes.forEach(({key},i) => { row[key]=values[i]; });
    else if (!n && days.has(day)) Object.assign(row,days.get(day));
    result.push(row);
  }
  return result;
}

function networkOptions(id,c,wanted) {
  const picker=byId(id);
  const networks=Object.entries(c?.networks || {}).map(([n,days])=>({
    n,total:Object.values(days).flat().reduce((a,b)=>a+b,0)
  })).sort((a,b)=>b.total-a.total);
  picker.replaceChildren(new Option(networks.length ? "All networks" : "All networks · breakdown unavailable",""),
    ...networks.map(({n,total})=>new Option(netLabel(n)+" · "+counts.format(total)+" tests in full period",n)));
  picker.disabled=!networks.length;
  if(networks.some(x=>x.n===wanted))picker.value=wanted;
}

function summaryTable(title,groups) {
  const wrap=element("div","table-scroll"),table=element("table");
  table.append(element("caption","",title));
  const head=table.createTHead().insertRow();
  for(const text of ["Selection","Days tested","Tests",...outcomes.map(o=>o.label)])head.append(element("th","",text));
  const body=table.createTBody();
  for(const [label,days] of groups) {
    const tr=body.insertRow(),total=days.reduce((sum,r)=>sum+count(r),0);
    tr.append(element("th","",label));
    tr.insertCell().textContent=days.filter(count).length+" / "+days.length;
    tr.insertCell().textContent=counts.format(total);
    for(const {key} of outcomes) {
      const n=days.reduce((sum,r)=>sum+r[key],0);
      tr.insertCell().textContent=total ? counts.format(n)+" · "+pct(n,total) : "—";
    }
  }
  wrap.append(table);return wrap;
}

// Compute only over the displayed overlap. A listed ASN can occur on many days.
function coverage(c,n,seriesRows) {
  const nets=new Set(),days=seriesRows.filter(r=>!r.outside);
  const breakdown=Object.entries(c.networks||{}).filter(([key])=>!n||key===n);
  let unlisted=0;
  const daily=seriesRows.map(row=>{
    if(row.outside)return null;
    let listed=0,unknown=0;
    for(const [key,totals] of breakdown){
      const hits=totals[row.date]?.reduce((a,b)=>a+b,0)||0;
      if(hits && key!=="0"){listed++;nets.add(key);}
      if(key==="0"){unknown+=hits;unlisted+=hits;}
    }
    return {tests:count(row),listed:breakdown.length?listed:null,unknown};
  });
  return {daily,size:days.length,tested:days.filter(count).length,
    total:days.reduce((s,r)=>s+count(r),0),networks:breakdown.length?nets.size:null,unlisted};
}

function coverageCalendar() {
  const box=byId("coverage");
  const choices=[[activeCase,network(),rows]];
  if(second) choices.push([second,otherNetwork(),otherRows]);
  const stats=choices.map(([c,n,points])=>coverage(c,n,points));
  const labels=choices.map(([c,n])=>seriesLabel(c,n));
  const summary=element("div","sampling");
  stats.forEach((s,i)=>{
    const card=element("div");
    card.append(element("b","",labels[i]),element("strong","",s.tested+" of "+s.size+" days tested"),
      element("span","",counts.format(s.total)+" tests · "+(s.networks===null?"network count unavailable":s.networks+(s.networks===1?" known network":" known networks"))+
        (s.unlisted?" · "+counts.format(s.unlisted)+" tests without a network number":"")));
    summary.append(card);
  });
  const calendar=element('div','sample-days');
  const describe=(d)=>!d?'Outside period':!d.tests?'No tests':counts.format(d.tests)+(d.tests===1?' test':' tests')+
    (d.listed===null?' · network count unavailable':' · '+d.listed+' known '+(d.listed===1?'network':'networks'))+
    (d.unknown?' · '+d.unknown+' unlisted':'');
  rows.forEach((row,i)=>{
    const button=element("button","sample-day");
    button.type="button";
    button.append(element("b","",dateLabel(row.date,false)));
    const text=[];
    stats.forEach((s,j)=>{
      const d=s.daily[i];
      button.append(element("span",!d?"outside":!d.tests?"gap":"",!d?"Outside":!d.tests?"No tests":counts.format(d.tests)));
      text.push(labels[j]+" · "+describe(d));
    });
    button.setAttribute("aria-label",row.date+" · "+text.join(". "));
    button.onclick=()=>{selected=i;showSelection();};
    calendar.append(button);
  });
  const note=element("p","hint","Each day shows test counts"+(second?" in selection order, first above second":"")+
    ". Choose a day for the number of networks. No tests means there is no evidence for that day. Outside means the date falls outside the saved period.");
  const focus=element("div","sample-selection");focus.id="sample-reading";focus.setAttribute("aria-live","polite");
  const jump=element("a","","Read outcomes for this day ↑");jump.href="#day-story";
  const share=element("a","","Link to this comparison");share.id="sample-link";
  box.replaceChildren(element("h4","","How much testing was there?"),summary,note,calendar,focus,jump," · ",share);
  box.updateDay=()=>{
    [...calendar.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===selected)));
    focus.replaceChildren(element("b","",rows[selected].date+" UTC"),...stats.map((s,i)=>element("span","",labels[i]+" · "+describe(s.daily[selected]))));
    share.href=byId("share-view").href.split("#")[0]+"#coverage";
  };
}

function comparisonTotals() {
  const box=byId("comparison-totals"),event=byId("before-after");
  box.replaceChildren();event.replaceChildren();
  if(second) {
    const common=rows.map((r,i)=>count(r)>0 && count(otherRows[i])>0);
    const paired=common.filter(Boolean).length;
    box.append(element("h4","","Compare the same days"),
      element("p","hint",paired+" UTC days have tests in both selections. These percentages use all tests on those shared days, including failed tests. The charts below retain every day."));
    if(paired)box.append(summaryTable("Outcomes on shared tested days",[
      [seriesLabel(activeCase,network()),rows.filter((_,i)=>common[i])],
      [seriesLabel(second,otherNetwork()),otherRows.filter((_,i)=>common[i])]
    ]));
  }
  if(activeCase.eventDate) {
    const day=activeCase.eventDate;
    event.append(element("h4","","Around the reported event"),
      element("p","hint","First selection only. The split uses the date in OONI’s finding. Changes can also reflect who ran tests."),
      summaryTable("All tested days in the first period",[
        ["Before "+day,rows.filter(r=>r.date<day)],["From "+day,rows.filter(r=>r.date>=day)]
      ]));
  }
}

function draw(day) {
  second=library.find(c=>c.id===byId("compare").value);
  rows=series(activeCase,network());
  otherRows=second?series(second,otherNetwork()):[];
  const target=rows.findIndex(r=>r.date===day);
  selected=target>=0?target:Math.max(0,rows.findLastIndex(count));
  byId("other-label").hidden=!second;
  byId("second-panel").hidden=!second;
  byId("second-selection").hidden=!second;
  byId("first-caption").textContent=seriesLabel(activeCase,network());
  byId("second-caption").textContent=second?seriesLabel(second,otherNetwork()):"";
  if(second?.eventDate)byId("second-caption").append(" · event marker "+second.eventDate);
  byId("comparison-note").textContent=second?
    (second.days?"Second selection · daily updates from ":"Second selection · historical tests from ")+second.since+" through "+nextDay(second.until,-1)+" UTC. Retrieved "+(second.capturedAt?.slice(0,10)||"date unavailable")+". Grey columns outside that period have no comparable record.":"";
  byId("dns-now").href="https://coolcode.ca/dnslens/compare-resolvers/#"+new URLSearchParams({host:activeCase.domain,mode:"record",type:"A"});
  byId("case-link").href=sourceURL(activeCase,network());
  byId("case-link").textContent=network()==="0"?"Open all networks in OONI ↗":"Open the full period in OONI ↗";
  showTotals();comparisonTotals();coverageCalendar();ribbon();showChart();showTable();showExamples();
}

function comparisonChanged(wanted) {
  const c=library.find(item=>item.id===byId("compare").value);
  networkOptions("other-network",c,wanted);
}


function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label) node.textContent = label;
  return node;
}

function nextDay(day, amount = 1) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function dateLabel(day, full = true) {
  return (full ? fullDate : shortDate).format(new Date(`${day}T00:00:00Z`));
}

function explorerURL(domain, code, since, until) {
  const url = new URL("https://explorer.ooni.org/search");
  for (const [key, value] of Object.entries({ domain, probe_cc: code, since, until, test_name: "web_connectivity" })) {
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

function measurementURL(uid) {
  return `https://explorer.ooni.org/m/${encodeURIComponent(uid)}`;
}

function showLegend() {
  const items = [...outcomes, { key: "gap", label: "No measurements" }];
  byId("legend").replaceChildren(...items.map(({ key, label }) => {
    const item = element("span", "legend-item");
    item.append(element("span", `swatch ${key}`), document.createTextNode(label));
    return item;
  }));
}

function showTotals() {
  const totals = [
    ["First selection · tests", rows.reduce((sum, row) => sum + count(row), 0)],
    ["Days tested", `${rows.filter((row) => count(row)).length} / ${rows.length}`],
    ["Anomalies", rows.reduce((sum, row) => sum + row.anomaly, 0)],
    ["Confirmed by OONI", rows.reduce((sum, row) => sum + row.confirmed, 0)],
  ];
  byId("metrics").replaceChildren(...totals.map(([label, value]) => {
    const metric = element("div", "metric");
    metric.append(element("strong", "", typeof value === "number" ? counts.format(value) : value), element("span", "", label));
    return metric;
  }));
}

function describe(r) {
  if(r.outside)return "Outside this saved period.";
  const total=count(r);
  if(!total)return "No measurements in this selection.";
  return counts.format(total)+" tests · "+outcomes.filter(({key})=>r[key]).map(({key,label})=>
    counts.format(r[key])+" "+label.toLowerCase()+" ("+pct(r[key],total)+")").join(" · ");
}

function dailyCard(c,n,r){
  const total=count(r), card=element("div","day-card");
  const status=dayStatus(r);
  card.dataset.result=status;
  const head=element("div","country-line");
  head.append(element("span","code",c.code),element("strong","",c.country));
  const meta=element("small","",c.domain+" · "+netLabel(n));
  card.append(head,meta);
  if(!total){
    card.append(element("b","",r.outside?"Outside this period":"No tests saved for this day"),
      element("p","hint",r.outside?"The date is outside this selection’s saved window.":"There is no evidence for this date and network."));
    return card;
  }
  const headline=r.confirmed ? "Blocking confirmed in "+counts.format(r.confirmed)+" of "+counts.format(total)+(total===1?" test":" tests")
    : r.anomaly ? "Unusual results, no confirmed block"
    : r.ok ? (r.failure?"No anomaly in completed tests":"No sign of blocking in these tests")
    : "Every test failed";
  const verdict=element("b","verdict",headline);
  const strip=element("div","split");
  strip.setAttribute("aria-hidden","true");
  const labels={ok:"without an anomaly",anomaly:"unusual",confirmed:"confirmed blocked",failure:"failed"};
  const parts=element("div","breakdown");
  for(const {key} of outcomes){
    if(!r[key])continue;
    const segment=element("span",key);
    segment.style.flex=String(r[key]);
    strip.append(segment);
    const keyLabel=element("span");
    keyLabel.append(element("i",key),counts.format(r[key])+" "+labels[key]);
    parts.append(keyLabel);
  }
  const link=element("a","",n==="0"?"All networks in OONI ↗":"Inspect in OONI ↗");
  link.href=sourceURL(c,n,r.date,nextDay(r.date));
  const footer=element("div","card-foot");
  footer.append(element("span","",counts.format(total)+(total===1?" test":" tests")),link);
  card.append(verdict,strip,parts,footer);
  return card;
}

// Keep navigation on the same UTC index for the cards, calendar, plots and CSV.
function ribbon(){
  const box=byId("ribbon");
  const pairs=[[activeCase,network(),rows]];
  if(second) pairs.push([second,otherNetwork(),otherRows]);
  const dates=contrastDates(activeCase,second,rows,otherRows,network(),otherNetwork());
  const labels=element("div","ribbon-labels");
  const grid=element("div","day-grid");
  grid.style.setProperty("--length",rows.length);
  for(const [c,n] of pairs)labels.append(element("span","",n?netLabel(n):c.code));
  rows.forEach((row,i)=>{
    const cell=element("button","date-cell");
    cell.type="button";
    const title=[dateLabel(row.date)+" UTC"];
    for(const [c,n,values] of pairs){
      const tile=element("i",dayStatus(values[i]));
      tile.setAttribute("aria-hidden","true");
      cell.append(tile);
      title.push(c.country+" · "+netLabel(n)+" · "+describe(values[i]));
    }
    cell.title=title.join(" · ");
    cell.setAttribute("aria-label",cell.title);
    cell.onclick=()=>{selected=i;showSelection();};
    cell.onkeydown=event=>{
      const targets={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:rows.length-1};
      if(!Object.hasOwn(targets,event.key))return;
      event.preventDefault();
      selected=Math.max(0,Math.min(rows.length-1,targets[event.key]));
      showSelection();grid.children[selected].focus({preventScroll:true});
    };
    grid.append(cell);
  });
  const axis=element("div","ribbon-dates");
  axis.append(element("span","",dateLabel(rows[0].date,false)),element("span","",dateLabel(rows.at(-1).date,false)));
  box.replaceChildren(labels,grid,axis);
  const next=byId("contrast"),note=byId("contrast-count");
  next.hidden=!dates.length;
  next.onclick=()=>{
    selected=dates.find(i=>i>selected)??dates[0];
    showSelection();
  };
  box.updateDay=()=>{
    [...grid.children].forEach((cell,i)=>{
      cell.setAttribute("aria-pressed",String(i===selected));cell.tabIndex=i===selected?0:-1;
    });
    const active=grid.children[selected];
    if(grid.scrollWidth>grid.clientWidth){
      grid.scrollLeft=active.offsetLeft+(active.offsetWidth-grid.clientWidth)/2;
    }
    next.disabled=dates.length===1 && dates[0]===selected;
    next.textContent=next.disabled?"Only difference selected":dates.some(i=>i>selected)?"Next difference →":"First difference →";
    note.textContent=dates.length ? dates.length+(dates.length===1?" day has":" days have")+
      " a confirmed block on one side and a normal result on the other." :
      "Each row shows one selection. Pick a day to see every outcome.";
  };
}

function installLibrary(){
  const dialog=byId("library"), input=byId("case-search");
  const result=byId("case-results");
  function show(){
    const found=findSaved(library,input.value);
    result.replaceChildren();
    byId("library-total").textContent=found.length?found.length+(found.length===1?" period":" periods"):"No saved cases match. Try another website or country.";
    for(const c of found){
      const btn=element("button","choice");
      btn.type="button";
      const description=element("span");
      description.append(element("strong","",c.domain+" · "+c.country),
        element("small","",dateLabel(c.since)+" – "+dateLabel(nextDay(c.until,-1))));
      const confirmed=c.rows.filter(r=>r.confirmed).length;
      const status=element("span","choice-status",c.days?"Canadian sample":confirmed?
        confirmed+(confirmed===1?" confirmed day":" confirmed days"):"Historical");
      if(confirmed)status.classList.add("hits");
      btn.append(description,status);
      btn.onclick=()=>{
        dialog.close();
        for(const key of ["period-filter","domain-filter","country-filter"])byId(key).value="";
        filterCases(c.id);
        byId("day-story").focus({preventScroll:true});
        byId("day-story").scrollIntoView();
      };
      result.append(btn);
    }
  }
  byId("browse").onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    input.value="";show();dialog.showModal();
    input.focus();
  };
  byId("close-library").onclick=()=>dialog.close();
  byId("lookup-more").onclick=()=>dialog.close();
  input.oninput=show;
  input.onkeydown=e=>{
    if(e.key==="ArrowDown"){e.preventDefault();result.firstElementChild?.focus();}
    if(e.key==="Enter" && result.childElementCount===1)result.firstElementChild.click();
  };
  result.onkeydown=e=>{
    if(!["ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();
    const target=e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling||input;
    target?.focus();
  };
}

function installSharing(){
  const manual=byId("manual");
  byId("copy-day").onclick=async()=>{
    const url=byId("share-day").href;
    try{
      await navigator.clipboard.writeText(url);
      if(url!==byId("share-day").href)return;
      byId("copy-day").querySelector("span").textContent="Copied";
      byId("copy-day").dataset.copied="true";
      byId("copy-status").textContent="Comparison link copied";
      byId("manual").hidden=true;
    }catch{
      if(url!==byId("share-day").href)return;
      manual.hidden=false;manual.value=url;manual.select();
      byId("copy-status").textContent="Copy this selected link.";
    }
  };
}

function explainDay(){
  const r=rows[selected],other=otherRows[selected],box=byId("readout");
  byId("story-title").textContent="What did the tests show on "+dateLabel(r.date)+"?";
  box.replaceChildren(dailyCard(activeCase,network(),r));
  if(second)box.append(dailyCard(second,otherNetwork(),other));
  let note="These results describe the tested networks on this day. Access can vary within a country and change over time.";
  if(!count(r))note="There is no first result to interpret on this date. Try a neighbouring day or another network.";
  else if(second && !count(other))note="There is no matching test on the other side for this date.";
  else if(second && second.domain!==activeCase.domain)note="These are different website names. Choose the same name on both sides to check whether it worked elsewhere.";
  else if(second && activeCase.id===second.id && network()===otherNetwork())note="Both sides show the same selection. Choose two different networks below.";
  else if(second && activeCase.code===second.code && (!Number(network())||!Number(otherNetwork())))note="These selections can include the same tests. Choose two distinct numbered networks to compare independent groups.";
  else if(second && ((r.confirmed && other.ok)||(other.confirmed && r.ok)))
    note="OONI saw evidence of blocking and also recorded normal results for this website on the same day. That weighs against an all-day worldwide outage. It does not establish a nationwide ban.";
  else if(second && !r.confirmed && !other.confirmed)note="Neither selection has a confirmed block that day. Unusual or failed tests alone cannot settle the cause.";
  byId("takeaway").textContent=note;
  const input=byId("story-day");
  input.min=activeCase.since;input.max=nextDay(activeCase.until,-1);input.value=r.date;
  byId("prev").disabled=selected===0;byId("next").disabled=selected===rows.length-1;
  const hits=rows.flatMap((v,i)=>v.confirmed?[i]:[]);
  const jump=byId("block-day");
  jump.hidden=!hits.length;
  jump.disabled=!hits.length||(hits.length===1&&hits[0]===selected);
  jump.textContent=!hits.length?"No confirmed days in first selection":jump.disabled?"Only confirmed day":
    (hits.some(i=>i>selected)?"Next":"First")+" confirmed day in "+activeCase.code+" →";
  jump.onclick=()=>{selected=hits.find(i=>i>selected)??hits[0];showSelection();};
  byId("share-day").href=byId("share-view").href.split("#")[0]+"#day-story";
}

function showSelection(focusChart) {
  const row=rows[selected];
  byId("selection-date").textContent=dateLabel(row.date)+" · "+seriesLabel(activeCase,network());
  byId("selection-outcomes").textContent=describe(row);
  byId("day-link").href=sourceURL(activeCase,network(),row.date,nextDay(row.date));
  byId("day-link").textContent=network()==="0"?"Inspect all networks ↗":"Inspect day in OONI ↗";
  const other=byId("second-selection");other.replaceChildren();
  if(second){
    const r=otherRows[selected],info=element("div");
    info.append(element("strong","",dateLabel(r.date)+" · "+seriesLabel(second,otherNetwork())),element("p","",describe(r)));
    other.append(info);
    if(!r.outside){
      const a=element("a","",otherNetwork()==="0"?"Inspect all networks ↗":"Inspect day in OONI ↗");
      a.href=sourceURL(second,otherNetwork(),r.date,nextDay(r.date));other.append(a);
    }
  }
  for(const id of ["chart","second-chart"])byId(id).querySelectorAll("button").forEach((button,i)=>{
    button.setAttribute("aria-pressed",String(i===selected));button.tabIndex=i===selected?0:-1;
    if(i===selected && id===focusChart)button.focus();
  });
  const input=byId("inspect-day");
  input.min=activeCase.since;input.max=nextDay(activeCase.until,-1);input.value=row.date;
  const q=new URLSearchParams({case:activeCase.id,day:row.date,view:byId("view").value,compare:second?.id||"none"});
  if(network())q.set("asn",network());
  if(second&&otherNetwork())q.set("otherAsn",otherNetwork());
  byId("share-view").href="?"+q+"#cases";
  byId("coverage").updateDay();
  byId("ribbon").updateDay();
  byId("copy-day").querySelector("span").textContent="Copy link";
  delete byId("copy-day").dataset.copied;
  byId("copy-status").textContent="";
  byId("manual").hidden=true;
  byId("ribbon-date").textContent=dateLabel(row.date)+" UTC";
  const yr=row.date.slice(0,4);
  const history=byId("history-year");
  history.href="https://coolcode.ca/domain-biography/?"+new URLSearchParams({domain:activeCase.domain,from:yr,to:yr});
  history.textContent="Look up "+activeCase.domain+" in the "+yr+" web archive →";
  explainDay();
}

function showChart(){
  const max=Math.max(1,...rows.map(count),...otherRows.map(count));
  plot("chart",rows,max,activeCase.eventDate);
  if(second)plot("second-chart",otherRows,max,second.eventDate);
  else byId("second-chart").replaceChildren();
  showSelection();
}

function plot(id,rows,max,eventDate) {
  const chart=byId(id);
  chart.style.setProperty("--days", rows.length);
  const share = byId("view").value === "share";

  const step = max > 5 ? Math.ceil(max / 10) * 5 : Math.ceil(max / 2);
  const ceiling = share ? 100 : step * 2;
  const axis = element("div", "axis");
  for (const value of [ceiling, ceiling / 2, 0]) axis.append(element("span", "", `${counts.format(value)}${share ? "%" : ""}`));
  axis.setAttribute("aria-hidden", "true");
  const bars = element("div", "bars");
  rows.forEach((row, index) => {
    const total = count(row);
    const button = element("button", `day${row.date === eventDate ? " event" : ""}${total ? "" : " no-data"}`);
    button.type = "button";
    if(row.outside)button.classList.add("outside");
    button.title=dateLabel(row.date)+" · "+describe(row);
    button.setAttribute("aria-label", button.title);
    const stack = element("span", "stack");
    stack.setAttribute("aria-hidden", "true");
    if (total) {
      for (const { key } of outcomes) {
        if (!row[key]) continue;
        const segment = element("span", key);
        const height = share ? (row[key] / total) * 100 : (row[key] / ceiling) * 100;
        segment.style.height = `${height}%`;
        stack.append(segment);
      }
    } else {
      stack.append(element("span", "gap"));
    }
    button.append(stack);
    button.addEventListener("click", () => { selected = index; showSelection(); });
    button.addEventListener("keydown", (event) => {
      const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: rows.length - 1 };
      if (!(event.key in targets)) return;
      event.preventDefault();
      selected = Math.min(rows.length - 1, Math.max(0, targets[event.key]));
      showSelection(id);
    });
    bars.append(button);
  });
  const labels = element("div", "axis-dates");
  const ticks = new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1]);
  for (const index of ticks) labels.append(element("span", "", dateLabel(rows[index].date, false)));
  chart.replaceChildren(axis, bars, labels);
}

function showTable() {
  const table = element("table");
  table.append(element("caption", "", `${activeCase.domain} in ${activeCase.country}, daily Web Connectivity tests (UTC)`));
  const header = table.createTHead().insertRow();
  for (const field of ["Date", ...outcomes.map(({ label }) => label), "Total"]) {
    const cell = element("th", "", field);
    cell.scope = "col";
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const line = body.insertRow();
    const headerCell = element("th", "", row.date);
    headerCell.scope = "row";
    line.append(headerCell);
    for (const { key } of outcomes) line.insertCell().textContent = count(row) ? counts.format(row[key]) : "—";
    line.insertCell().textContent = count(row) ? counts.format(count(row)) : "—";
  }
  byId("table").replaceChildren(table);
}

function showExamples() {
  const list = byId("example-list");
  const examples = (activeCase.examples || []).filter(r=>!network() || String(r.asn).replace(/^AS/i,"")===network());
  byId("examples").hidden = !examples.length;
  list.replaceChildren();
  for (const result of examples) {
    const item = element("li");
    const kind = outcomes.find(({ key }) => key === result.outcome)?.label || "Measurement";
    const anchor = element("a", "", `${dateLabel(result.time.slice(0, 10))} · ${result.asn} · ${kind} ↗`);
    anchor.href = measurementURL(result.uid);
    item.append(anchor);
    list.append(item);
  }
}

function showNetworks(c) {
  const groups=Object.keys(c.networks||{}).map(n=>[n,series(c,n)]);
  byId("network-list").hidden=!groups.length;
  const total=days=>days.reduce((sum,r)=>sum+count(r),0);
  groups.sort((a,b)=>total(b[1])-total(a[1]));
  const table=summaryTable("All participating networks in this period",groups).querySelector("table");
  table.querySelectorAll("tbody th").forEach((cell,i)=>{
    const n=groups[i][0],button=element("button","",netLabel(n));
    button.type="button";
    button.onclick=()=>{
      byId("network").value=n;
      draw(rows[selected].date);
      byId("network-list").open=false;
      byId("network").focus();
    };
    cell.replaceChildren(button);
  });
  byId("network-table").replaceChildren(table);
}

function showCase(caseData) {
  activeCase = caseData;
  showNetworks(caseData);
  const initial=new URLSearchParams(location.search);
  const restore=initial.get("case")===caseData.id;
  const candidates=library.filter(c=>c.since<caseData.until && c.until>caseData.since && c.rows.length)
    .sort((a,b)=>Number(b.domain===caseData.domain)-Number(a.domain===caseData.domain)||a.country.localeCompare(b.country));
  const picker=byId("compare");
  picker.replaceChildren(new Option("No comparison","none"),...candidates.map(c=>new Option(
    c.id===caseData.id?"Same case · compare two networks":c.domain+" · "+c.country+" · "+c.since,c.id)));
  const suggested=candidates.find(c=>c.id!==caseData.id&&c.domain===caseData.domain&&c.code==="CA") ||
    candidates.find(c=>c.id!==caseData.id&&c.domain===caseData.domain);
  const wanted=(restore?initial.get("compare"):null)||caseData.compare;
  picker.value=wanted==="none"||candidates.some(c=>c.id===wanted)?wanted:suggested?.id||"none";
  networkOptions("network",caseData,restore?initial.get("asn"):null);
  comparisonChanged(restore?initial.get("otherAsn"):null);
  if(restore&&["share","count"].includes(initial.get("view")))byId("view").value=initial.get("view");
  byId("case-picker").value = caseData.id;
  byId("permalink").href = `?case=${encodeURIComponent(caseData.id)}#cases`;
  byId("domain-page").hidden = !caseData.rows.length;
  byId("domain-page").href = `./domains/${caseData.domain}/`;
  byId("case-meta").textContent = `${caseData.country} (${caseData.code}) · ${dateLabel(caseData.since)} – ${dateLabel(nextDay(caseData.until, -1))} UTC`;
  byId("case-title").textContent = caseData.domain;
  byId("period-label").textContent=caseData.days?"Canadian sample · "+caseData.days+" days":"Historical case";
  for(const anchor of document.querySelectorAll(".starters a")){
    if(new URL(anchor.href).searchParams.get("case")===caseData.id)anchor.setAttribute("aria-current","true");
    else anchor.removeAttribute("aria-current");
  }
  byId("case-description").textContent = caseData.description;
  byId("report-link").hidden = !caseData.report;
  if (caseData.report) byId("report-link").href = caseData.report;
  byId("event-note").hidden = !caseData.eventDate;
  if (caseData.eventDate) byId("event-note").textContent = `${dateLabel(caseData.eventDate)} · Date highlighted in OONI’s finding`;
  const captured = caseData.capturedAt && fullDate.format(new Date(caseData.capturedAt));
  const behind = caseData.days && caseData.until < nextDay(new Date().toISOString().slice(0, 10), -2);
  byId("snapshot").textContent = captured
    ? `${behind ? "Earlier snapshot" : "Data retrieved"} ${captured}${behind ? ". OONI Explorer may have newer results." : " · OONI Web Connectivity"}`
    : "Snapshot unavailable. Check the period in OONI Explorer.";
  byId("timing").textContent=(caseData.days?"Daily update · "+caseData.days+"-day window":"Historical case · fixed dates")+
    " · "+(captured?"Results saved "+captured+" UTC":"No saved retrieval date")+
    (behind?". This copy is older than the usual window. Check OONI for newer tests.":". These are saved measurements.");
  draw((restore&&initial.get("day")) || caseData.eventDate);
  const warnings=[];
  if(restore&&initial.get("day")&&rows[selected].date!==initial.get("day"))warnings.push("The linked day is outside this capture. Showing an available date.");
  if(restore&&initial.get("asn")&&network()!==initial.get("asn"))warnings.push("The linked network is unavailable. Showing all networks.");
  if(restore&&initial.get("otherAsn")&&otherNetwork()!==initial.get("otherAsn"))warnings.push("The linked comparison network is unavailable.");
  if(wanted&&picker.value!==wanted)warnings.push("The linked comparison period no longer overlaps. Check the selections below.");
  byId("restore-note").textContent=warnings.join(" ");
  byId("restore-note").hidden=!warnings.length;
}

function filterCases(preferred) {
  const domain = byId("domain-filter").value;
  const country = byId("country-filter").value;
  const kind=byId("period-filter").value;
  const matches=item=>!kind || (kind==="rolling"?!!item.days:kind==="fixed"?!item.days:item.rows.some(r=>r.confirmed));
  const results = library.filter(item => matches(item) && (!domain || item.domain === domain) && (!country || item.code === country));
  const picker = byId("case-picker");
  picker.replaceChildren(...results.map(item => new Option(
    `${item.domain} · ${item.country} · ${item.days ? "Rolling " + item.days + " days" : dateLabel(item.since)}`, item.id
  )));
  picker.disabled = !results.length;
  byId("case-panel").hidden = !results.length;
  byId("clear-filters").disabled = !domain && !country && !kind;
  updateFilterToggle();
  byId("empty").hidden=!!results.length;
  byId("filter-summary").textContent = results.length
    ? counts.format(results.length)+(results.length===1?" result":" results") : "No matches";
  if (results.length) showCase(results.find(item => item.id === preferred) || results[0]);
}

function updateFilterToggle(){
  const toggle=byId("filter-toggle");
  const count=["period-filter","domain-filter","country-filter"].filter(id=>byId(id).value).length;
  toggle.textContent=toggle.getAttribute("aria-expanded")==="true"?"Close filters ↑":
    (count?"Filters ("+count+")":"Filter cases")+" ↓";
}
byId("filter-toggle").onclick=event=>{
  const toggle=event.currentTarget;
  toggle.setAttribute("aria-expanded",String(toggle.getAttribute("aria-expanded")!=="true"));
  updateFilterToggle();
};

async function loadCases() {
  try {
    const response = await fetch("./snapshots.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    library = await response.json();
    if(!library.length)throw Error("Empty case library");
    for (const domain of [...new Set(library.map(item => item.domain))].sort()) {
      byId("domain-filter").add(new Option(domain, domain));
    }
    const countries = new Map(library.map(item => [item.country, item.code]));
    for (const country of [...countries.keys()].sort()) {
      byId("country-filter").add(new Option(country, countries.get(country)));
    }
    for (const id of ["domain-filter", "country-filter", "period-filter"]) {
      byId(id).addEventListener("change", () => filterCases(activeCase?.id));
    }
    byId("case-picker").addEventListener("change", () => showCase(library.find(item => item.id === byId("case-picker").value)));
    byId("clear-filters").addEventListener("click", () => {
      byId("period-filter").value = "";
      byId("domain-filter").value = "";
      byId("country-filter").value = "";
      filterCases();
    });
    if(byId("library").showModal)installLibrary();
    installSharing();
    showLegend();
    filterCases(new URLSearchParams(location.search).get("case") || library.find(c=>c.default)?.id);
    byId("load-status").hidden = true;
    byId("workspace").hidden = false;
    byId("ribbon").updateDay();
    if(["#day-story","#daily","#coverage","#networks"].includes(location.hash))byId(location.hash.slice(1)).scrollIntoView({behavior:"instant"});
  } catch (error) {
    console.error(error);
    byId("load-status").textContent = "The snapshots could not be loaded. The OONI lookup below is still available.";
  }
}

byId("view").addEventListener("change", showChart);
byId("compare").onchange=()=>{comparisonChanged();draw(rows[selected].date);};
for(const id of ["network","other-network"])byId(id).onchange=()=>draw(rows[selected].date);
byId("prev").onclick=()=>{if(selected>0){selected--;showSelection();}};
byId("next").onclick=()=>{if(selected<rows.length-1){selected++;showSelection();}};
byId("story-day").onchange=byId("inspect-day").onchange=e=>{
  const i=rows.findIndex(r=>r.date===e.target.value);
  if(i>=0)selected=i;
  showSelection();
};
byId("download").onclick=()=>{
  const lines=[["case","hostname","country","probe_asn","utc_day","coverage","ok","anomaly","confirmed","failure","retrieved","source","attribution","licence"]];
  for(const [c,n,days] of [[activeCase,network(),rows],[second,otherNetwork(),otherRows]]){
    if(!c)continue;
    for(const r of days)lines.push([c.id,c.domain,c.code,n||"all",r.date,r.outside?"outside window":count(r)?"tested":"gap",
      ...outcomes.map(({key})=>count(r)?r[key]:""),c.capturedAt||"",r.outside?"":sourceURL(c,n,r.date,nextDay(r.date)),"Adapted from OONI Web Connectivity","https://creativecommons.org/licenses/by-nc-sa/4.0/"]);
  }
  const data=lines.map(line=>line.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([data],{type:"text/csv;charset=utf-8"}));
  const a=element("a");a.href=url;a.download=activeCase.id+"-daily.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
const today = new Date().toISOString().slice(0, 10);
byId("from").value = nextDay(today, -31);
byId("through").value = nextDay(today, -1);
byId("lookup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("domain").value.trim();
  const code = byId("country").value.trim().toUpperCase();
  const since = byId("from").value;
  const through = byId("through").value;
  const error = byId("lookup-error");
  error.hidden = true;
  let domain = "";
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!url.username && !url.password) domain = url.hostname.replace(/\.$/, "");
  } catch (invalid) {
    domain = "";
  }
  const validDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
  let problem = "";
  if (!validDomain.test(domain)) problem = "Enter a public domain name, such as example.org.";
  else if (code && !/^[A-Z]{2}$/.test(code)) problem = "Enter a two-letter country code or leave the field blank.";
  else if (since && through && since > through) problem = "Choose an end date on or after the start date.";
  if (problem) {
    error.textContent = problem;
    error.hidden = false;
    return;
  }
  window.location.assign(explorerURL(domain, code, since, through ? nextDay(through) : ""));
});
loadCases();
