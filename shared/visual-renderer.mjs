/** Trusted vector shapes; imported recipes can select parameters, never SVG or executable code. */
import { resolveVisual } from './visuals.mjs';

const ellipse = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect = (x, y, w, h, r, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const group = (x, y, angle, content) => `<g transform="translate(${x} ${y}) rotate(${angle})">${content}</g>`;
function plate(p) {
  return ellipse(320, 291, 174, 17, '#30261D', 'opacity=".07"') + ellipse(320, 178, 184, 125, p.dish) + ellipse(320, 178, 151, 99, 'none', 'stroke="#30261D" stroke-width="2" opacity=".12"');
}
function bowl(p, food = p.food) {
  return ellipse(320, 294, 151, 15, '#30261D', 'opacity=".07"') + path('M159 161Q166 290 320 290T481 161Z', p.dish) + ellipse(320, 158, 163, 83, p.dish, 'stroke="#30261D" stroke-width="2" stroke-opacity=".12"') + ellipse(320, 158, 144, 68, food);
}
function herb(x, y, p, a = 0) {
  return group(x, y, a, ellipse(-7, -3, 17, 7, p.garnish, 'transform="rotate(25)"') + ellipse(7, -8, 17, 7, p.garnish, 'transform="rotate(-35)"') + path('M-16 5 17-11', 'none', 'stroke="white" stroke-width="2" opacity=".35"'));
}
function garnish(kind, p) {
  const positions = [[243,153,-20],[359,141,25],[310,220,10],[395,203,-25]];
  if (kind === 'herbs') return positions.map(([x,y,a]) => herb(x,y,p,a)).join('');
  if (kind === 'seeds') return Array.from({length:18}, (_, i) => ellipse(231 + (i*37)%175, 139 + (i*19)%89, 4, 2, p.garnish, `transform="rotate(${i*17} ${231+(i*37)%175} ${139+(i*19)%89})"`)).join('');
  if (kind === 'cheese') return positions.map(([x,y,a]) => group(x,y,a,path('M-15-5 12-10 20 7-10 12Z', p.garnish))).join('');
  return '';
}
function protein(kind, p) {
  if (!kind || kind === 'none') return '';
  const positions = [[263,177,-20],[356,206,18]];
  if (kind === 'sausages') return positions.map(([x,y,a]) => group(x,y,a,path('M-47-10Q-3-31 45-7Q59 7 44 17Q-1 0-40 13Q-57 15-47-10Z',p.accent) + path('M-31-5Q0-17 31-4','none','stroke="white" stroke-opacity=".25" stroke-width="4" stroke-linecap="round"'))).join('');
  if (kind === 'fish') return group(324,185,-12,path('M-61-32Q-16-58 63-17L47 36Q-5 48-64 19Z',p.accent)+path('M-43-25-24 26M-15-33 4 32M15-31 34 31','none','stroke="white" stroke-width="3" opacity=".35"'));
  return [[251,169,-10],[340,152,20],[363,214,-15],[281,227,12]].map(([x,y,a]) => group(x,y,a,kind==='meatballs'?circle(0,0,20,p.accent):rect(-20,-14,40,28,kind==='tofu'?3:12,p.accent)) + ellipse(x-7,y-7,8,3,'white','opacity=".15"')).join('');
}
function topping(kind, p) {
  if (kind === 'chocolate') return path('M217 147Q261 174 290 153T363 159T419 148M239 186Q286 210 323 188T397 191','none',`stroke="${p.accent}" stroke-width="9" stroke-linecap="round"`);
  if (kind === 'cream') return path('M247 165C270 124 389 129 389 170S273 220 278 183 362 157 355 181','none',`stroke="${p.dish}" stroke-width="8" stroke-linecap="round"`);
  if (kind === 'fruit') return [[270,158],[361,173],[322,222]].map(([x,y])=>circle(x,y,15,p.accent)+ellipse(x-4,y-5,4,2,'white','opacity=".35"')).join('');
  return '';
}
function grains(p, round = false) {
  let out = ellipse(320,180,139,88,p.food);
  for (let j=0;j<12;j++) for(let i=0;i<16;i++) {
    const x=202+i*16+(j%2)*7,y=119+j*11;
    if (((x-320)/132)**2+((y-180)/82)**2<1) out += ellipse(x,y,round?3:7,round?2:2.5,i%3===0?p.accent:p.dish,`opacity="${i%3===0?'.24':'.4'}" transform="rotate(${(i*31+j*19)%120} ${x} ${y})"`);
  }
  return out;
}
function foodShape(id, p, d) {
  if (id === 'couscous' || id === 'butternut' || id === 'generic-cuisine') {
    let out=plate(p)+grains(p,id==='couscous');
    if(id==='couscous')out+=[[224,171],[303,131],[388,158],[291,235],[399,212]].map(([x,y],i)=>group(x,y,i*23,rect(-15,-8,30,16,5,i%2?p.dish:p.accent))).join('');
    return out+protein(d.protein,p)+garnish(d.garnish,p);
  }
  if(id==='soupe')return bowl(p)+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='mijote')return bowl(p)+[[227,146],[297,123],[384,139],[271,191],[390,188]].map(([x,y],i)=>group(x,y,i*17,rect(-17,-10,34,20,6,p.accent))).join('')+protein(d.protein,p)+garnish(d.garnish,p);
  if(id==='salade')return plate(p)+[[225,146,-30],[285,124,10],[359,127,45],[408,164,50],[398,215,5],[333,230,-20],[264,220,30],[311,179,20]].map(([x,y,a],i)=>group(x,y,a,path('M-30 0Q-25-32 0-26T31 0Q20 26 0 25T-30 0Z',i%3===0?p.garnish:p.food)+path('M-24 0H25','none','stroke="white" stroke-width="2" opacity=".3"'))).join('')+[[254,155],[366,165],[304,218]].map(([x,y])=>circle(x,y,16,p.accent)+circle(x,y,10,p.dish,'opacity=".2"')).join('')+protein(d.protein,p)+garnish(d.garnish,p);
  if(id==='pates')return plate(p)+ellipse(320,180,136,85,p.accent)+Array.from({length:16},(_,i)=>{const x=231+(i*43)%178,y=132+(i*29)%97;return group(x,y,i*29,path('M-25 0C-25-21 25-21 25 0S-25 21-25 0','none',`stroke="${p.food}" stroke-width="10" stroke-linecap="round"`));}).join('')+protein(d.protein,p)+garnish(d.garnish,p);
  if(id==='gnocchis')return plate(p)+ellipse(320,180,139,88,p.accent,'opacity=".65"')+[[236,142,-25],[284,130,10],[340,128,-10],[390,155,30],[250,187,20],[302,180,-20],[355,181,15],[407,199,-35],[279,226,-10],[335,230,25],[370,224,-10]].map(([x,y,a])=>group(x,y,a,rect(-23,-14,46,28,13,p.food)+path('M-9-10V10M-1-11V11M7-10V10','none','stroke="#614C30" stroke-width="2" opacity=".28"'))).join('')+protein(d.protein,p)+garnish(d.garnish,p);
  if(id==='gratin')return ellipse(320,294,194,17,'#30261D','opacity=".07"')+rect(105,138,430,77,20,p.dish)+rect(131,68,378,221,35,p.dish,'stroke="#30261D" stroke-width="2" stroke-opacity=".15"')+rect(147,82,346,190,25,p.food)+Array.from({length:28},(_,i)=>ellipse(175+(i*53)%286,110+(i*31)%130,10+(i%4)*3,5,p.accent,`opacity="${.2+(i%3)*.1}"`)).join('')+garnish(d.garnish,p);
  if(id==='tarte')return plate(p)+ellipse(320,181,137,88,p.accent)+ellipse(320,174,128,80,p.food)+Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return ellipse(320+130*Math.cos(a),177+81*Math.sin(a),6,5,p.dish,'opacity=".45"');}).join('')+path('M320 174 407 234M320 174 348 256','none',`stroke="${p.accent}" stroke-width="4"`)+garnish(d.garnish,p);
  if(id==='vol-au-vent')return plate(p)+ellipse(320,194,135,81,p.food,'opacity=".5"')+path('M239 144Q264 67 354 88Q412 99 421 158L411 225Q336 263 244 223Z',p.food)+ellipse(327,147,82,51,p.food,'stroke="#30261D" stroke-opacity=".2" stroke-width="4"')+ellipse(329,150,63,36,p.accent)+ellipse(325,159,79,44,p.dish)+[[269,151],[307,172],[352,147],[375,176]].map(([x,y])=>ellipse(x,y,16,10,p.accent)).join('')+garnish(d.garnish,p);
  if(id==='crepes')return plate(p)+[[270,153,-15],[345,190,20],[292,211,45]].map(([x,y,a])=>group(x,y,a,ellipse(0,0,92,58,p.accent)+ellipse(-3,-4,87,54,p.food)+path('M-70 4Q-20-61 58-3M-65 17Q-10-38 47 13','none',`stroke="${p.accent}" stroke-width="4" opacity=".55"`))).join('')+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='galettes')return plate(p)+[[266,150,-17],[346,208,15]].map(([x,y,a])=>group(x,y,a,rect(-80,-64,160,128,25,p.accent)+rect(-74,-58,148,116,21,p.food)+Array.from({length:16},(_,i)=>rect(-48+(i%4)*31,-37+Math.floor(i/4)*31,22,22,4,p.accent,'opacity=".8"')).join(''))).join('')+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='cookies')return plate(p)+[[247,143,-15],[343,130,15],[284,216,10],[391,205,-20]].map(([x,y,a])=>group(x,y,a,circle(0,0,55,p.accent,'opacity=".6"')+circle(0,-3,50,p.food)+(d.topping==='chocolate'?[[-20,-20],[17,-25],[3,3],[-25,20],[26,16]].map(([xx,yy])=>path(`M${xx} ${yy}l12-3 3 12-12 3Z`,p.accent)).join(''):''))).join('')+(d.topping!=='chocolate'?topping(d.topping,p):'')+garnish(d.garnish,p);
  if(id==='rolls')return ellipse(320,294,195,17,'#30261D','opacity=".07"')+rect(116,65,410,222,23,p.dish,'stroke="#30261D" stroke-opacity=".15" stroke-width="3"')+[128,222].flatMap(y=>[188,277,366,455].map(x=>group(x,y,0,circle(0,0,46,p.accent)+circle(0,-3,42,p.food)+path('M-31-10C-22-43 33-38 34-3S-22 31-23 4 22-18 17 2-1 18-3 5','none',`stroke="${p.accent}" stroke-width="8" stroke-linecap="round"`)))).join('')+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='cake')return plate(p)+path('M230 121 397 150 420 233 252 208Z',p.accent)+path('M230 121 397 150 375 230 208 201Z',p.food)+path('M230 121 340 97 397 150 287 173Z',p.accent)+ellipse(322,227,58,27,p.food)+[[290,218],[323,236],[348,221]].map(([x,y])=>circle(x,y,4,p.accent)).join('')+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='generic-douceur')return plate(p)+ellipse(320,196,93,53,p.accent)+path('M227 195 241 129Q320 95 399 129L413 195Z',p.food)+ellipse(320,130,79,34,p.dish)+topping(d.topping,p)+garnish(d.garnish,p);
  if(id==='margarita')return ellipse(320,300,110,15,'#30261D','opacity=".07"')+path('M320 202V293M255 299H385','none',`stroke="${p.accent}" stroke-width="7" stroke-linecap="round"`)+path('M204 75 320 210 436 75Z',p.dish,`stroke="${p.accent}" stroke-width="4"`)+path('M220 93 320 206 420 93Z',p.food)+path('M262 102 298 106 292 140 257 135ZM325 119 361 113 369 146 334 154Z',p.dish,'opacity=".65"')+ellipse(320,75,116,14,p.dish,`stroke="${p.accent}" stroke-width="3"`)+citrus(d.garnish,p,420,92);
  if(id==='generic-boisson')return ellipse(320,302,92,13,'#30261D','opacity=".07"')+path('M247 68H393L380 292Q320 311 260 292Z',p.dish,`stroke="${p.accent}" stroke-width="4"`)+path('M255 119H385L374 283Q320 299 266 283Z',p.food)+ellipse(320,119,65,12,p.food)+rect(274,134,37,35,5,p.dish,'opacity=".5"')+rect(325,180,37,35,5,p.dish,'opacity=".5"')+path('M350 191 369 44','none',`stroke="${p.accent}" stroke-width="7"`)+citrus(d.garnish,p,390,98);
  throw new Error('Modèle graphique non implémenté.');
}
function citrus(kind,p,x,y) { return kind==='citrus'?group(x,y,25,circle(0,0,45,p.garnish)+circle(0,0,38,p.food)+path('M0-33V33M-33 0H33M-24-24 24 24M-24 24 24-24','none',`stroke="${p.dish}" stroke-width="3"`)):''; }

export function renderVisual(recipe, variant = null) {
  const v=resolveVisual(recipe,variant);
  if(!v.enabled)return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="recipe-art" data-visual-template="${v.template}" viewBox="0 0 640 360" aria-hidden="true" focusable="false">${rect(0,0,640,360,0,v.palette.background)}${foodShape(v.template,v.palette,v.details)}</svg>`;
}
