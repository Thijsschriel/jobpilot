const sections = {
  experience: {title:'Ervaring', item:'Ervaring', fields:[
    ['title','Functie of rol'],['organization','Werkgever, organisatie of project'],['period','Periode'],['details','Taken en resultaten','textarea']
  ]},
  education: {title:'Opleiding', item:'Opleiding', fields:[
    ['title','Opleiding of cursus'],['organization','School of organisatie'],['period','Periode'],['details','Diploma, certificaat of toelichting','textarea']
  ]}
};
const details = [
  ['name','Volledige naam'],['headline','Gewenste functie of korte titel'],
  ['city','Woonplaats'],['email','E-mailadres','email'],['phone','Telefoonnummer','tel'],
  ['summary','Over mij','textarea'],['skills','Kwaliteiten en vaardigheden (komma’s of nieuwe regels)','textarea'],
  ['languages','Talen','textarea'],['extras','Overig, zoals rijbewijs of certificaten','textarea']
];

export function fillFromProfile(draft, profile) {
  function addDescription(entries, text) {
    return entries.some(row=>Object.values(row).some(value=>value.trim())) || !text?.trim()
      ? entries : [{details:text}];
  }
  return {...draft,
    city:draft.city?.trim()?draft.city:profile.city,
    skills:draft.skills?.trim()?draft.skills:profile.skills,
    experience:addDescription(draft.experience||[],profile.experience),
    education:addDescription(draft.education||[],profile.education)
  };
}

export function cvEditor(draft, ui) {
  const {escape, field, area} = ui;
  const control = ([name,label,type],value) => type==='textarea' ? area(label,name,value) : field(label,name,value,type,'maxlength="140"');
  return `<div class="cv-layout">
    <form id="cv-form" class="stack" autocomplete="off">
      <section class="panel stack">
        <h2>Jouw gegevens</h2>
        <p class="small">Je concept wordt in deze browser bewaard. Deel alleen contactgegevens die je op je cv wilt zetten.</p>
        <div class="actions"><button type="button" class="btn" data-cv="profile">Vul lege onderdelen vanuit mijn profiel</button></div>
        <div class="form-grid">${details.map(def=>control(def,draft[def[0]])).join('')}</div>
      </section>
      ${Object.entries(sections).map(([key,section])=>`<section class="panel stack">
        <div class="section-head"><h2>${section.title}</h2><button type="button" class="btn" data-cv="add" data-section="${key}">Toevoegen</button></div>
        ${key==='experience'?'<p class="small">Je kunt ook stages, vrijwilligerswerk en schoolprojecten toevoegen.</p>':''}
        ${(draft[key]||[]).map((row,index)=>`<fieldset class="cv-entry form-grid" data-section="${key}" data-index="${index}">
          <legend>${section.item} ${index+1}</legend>
          ${section.fields.map(def=>control(def,row[def[0]])).join('')}
          <button type="button" class="textbtn" data-cv="remove" aria-label="${escape(section.item)} ${index+1} verwijderen">Verwijderen</button>
        </fieldset>`).join('')}
      </section>`).join('')}
    </form>
    <section class="cv-preview">
      <div class="section-head"><h2>Voorbeeld</h2><button type="button" class="btn primary" data-cv="print">Opslaan als PDF</button></div>
      <article id="cv-paper">${cvPreview(draft,escape)}</article>
    </section>
  </div>`;
}

export function cvPreview(draft, escape) {
  const show = value=>escape(value?.trim());
  const contacts = [draft.city,draft.email,draft.phone].filter(value=>value?.trim()).map(show);
  const section = (title, body)=>body ? `<section class="cv-paper-section"><h3>${title}</h3>${body}</section>` : '';
  const paragraph = value=>value?.trim() ? '<p>'+show(value)+'</p>' : '';
  const name=show(draft.name);
  return `<div class="cv-name">${name||'Jouw naam'}</div>
    ${draft.headline?.trim()?'<p class="cv-headline">'+show(draft.headline)+'</p>':''}
    ${contacts.length?'<p class="cv-contact">'+contacts.join(' · ')+'</p>':''}
    ${section('Over mij',paragraph(draft.summary))}
    ${Object.entries(sections).map(([key,def])=>section(def.title,(draft[key]||[]).filter(row=>Object.values(row).some(value=>value.trim())).map(row=>`<div class="cv-paper-entry">
      ${row.title?.trim()?'<h4>'+show(row.title)+'</h4>':''}
      ${[row.organization,row.period].some(value=>value?.trim())?'<p class="cv-period">'+[row.organization,row.period].filter(value=>value?.trim()).map(show).join(' · ')+'</p>':''}
      ${paragraph(row.details)}
    </div>`).join(''))).join('')}
    ${section('Kwaliteiten en vaardigheden',paragraph(draft.skills))}
    ${section('Talen',paragraph(draft.languages))}
    ${section('Overig',paragraph(draft.extras))}`;
}
