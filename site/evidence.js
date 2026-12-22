"use strict";

// A cell summarizes a day. The full counts in the outcome cards remain
// authoritative when several kinds of observations occur on the same day.
function dayStatus(row) {
  if (!row || row.outside) return "outside";
  for (const key of ["confirmed", "anomaly", "ok", "failure"]) {
    if (row[key]>0) return key;
  }
  return "gap";
}

// Require independent groups. A single network vs its own country's pooled
// total can count some of the same observations, so it is deliberately excluded.
function contrastDates(first, second, left, right, networkA, networkB) {
  if (!second || first.domain !== second.domain) return [];
  if (first.code === second.code &&
     (!Number(networkA) || !Number(networkB) || networkA === networkB)) return [];
  return left.flatMap((a,i) => {
    const b=right[i];
    if (!b || a.outside || b.outside || a.date!==b.date) return [];
    return ((a.confirmed>0 && b.ok>0) || (b.confirmed>0 && a.ok>0)) ? [i] : [];
  });
}

function findSaved(cases, raw) {
  const fold = s=>s.normalize("NFKD").replace(/\p{Mark}/gu,"").toLowerCase().trim();
  const terms=fold(raw).split(/\s+/).filter(Boolean);
  return cases.filter(c=>{
    const end=new Date(c.until+"T00:00:00Z");
    end.setUTCDate(end.getUTCDate()-1);
    const words=fold([c.domain,c.country,c.code,c.since,end.toISOString().slice(0,10),
      c.featured || "",c.days?"rolling daily":"historical"].join(" "));
    return terms.every(t=>words.includes(t));
  });
}

if (typeof module!=="undefined") module.exports={dayStatus,contrastDates,findSaved};
