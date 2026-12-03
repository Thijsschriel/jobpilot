import {position} from './model.js';

let leafletLoader;
function loadLeaflet() {
  leafletLoader ??= new Promise((resolve,reject)=>{
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    stylesheet.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
    stylesheet.crossOrigin = 'anonymous';
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = 'anonymous';
    let remaining=2;
    for (const asset of [stylesheet,script]) {
      asset.addEventListener('load',()=>{if (--remaining===0) resolve(window.L);},{once:true});
      asset.addEventListener('error',()=>{stylesheet.remove();script.remove();reject(new Error('Leaflet kon niet laden.'));},{once:true});
    }
    document.head.append(stylesheet,script);
  }).catch(error=>{leafletLoader=undefined;throw error;});
  return leafletLoader;
}

export function groupVacancies(jobs) {
  const groups = new Map();
  for (const job of jobs) {
    const point = position(job.location);
    if (!point) continue;
    const key = point.join(',');
    if (!groups.has(key)) groups.set(key,{point,place:job.location.split(',')[0].trim(),jobs:[]});
    groups.get(key).jobs.push(job);
  }
  return [...groups.values()];
}

export function mountVacancyMap(container,{jobs,home,selectedId,onSelect}) {
  let map;
  loadLeaflet().then(L=>{
    if (!container.isConnected) return;
    const groups = groupVacancies(jobs);
    map = L.map(container,{scrollWheelZoom:false});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-bijdragers</a>'
    }).addTo(map);
    let selectedMarker;
    for (const {point,place,jobs:localJobs} of groups) {
      const count = localJobs.length;
      const title = place+' · '+count+(count===1?' vacature':' vacatures');
      const marker = L.marker(point,{title,icon:L.divIcon({
        className:'vacancy-marker',html:count===1?'':String(count),iconSize:[30,30],iconAnchor:[15,15],popupAnchor:[0,-12]
      })}).addTo(map);
      marker.getElement()?.setAttribute('aria-label',title);
      const popup = document.createElement('div');
      popup.className = 'vacancy-marker-popup';
      const heading = document.createElement('strong');
      heading.textContent = title;
      const list = document.createElement('ul');
      for (const job of localJobs) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'vacancy-title';
        button.textContent = job.title;
        button.addEventListener('click',()=>onSelect(job));
        const employer = document.createElement('small');
        employer.textContent = job.company;
        item.append(button,employer);
        list.append(item);
      }
      popup.append(heading,list);
      marker.bindPopup(popup,{maxHeight:230});
      if (localJobs.some(job=>job.id===selectedId)) selectedMarker=marker;
    }
    if (groups.length>1) map.fitBounds(groups.map(group=>group.point),{padding:[35,35],maxZoom:12});
    else map.setView(groups[0]?.point || home || [52.09,5.12],11);
    selectedMarker?.openPopup();
  }).catch(()=>{
    if (container.isConnected) container.textContent='De interactieve kaart kon niet laden. Gebruik de vacaturekeuze boven de kaart.';
  });
  return ()=>map?.remove();
}
