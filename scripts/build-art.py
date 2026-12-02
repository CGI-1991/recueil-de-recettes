"""Local vector illustrations for the recipe cards. No remote image dependency."""
from pathlib import Path
import math

out=Path(__file__).resolve().parents[1]/'public/assets'
out.mkdir(exist_ok=True)
def svg(name,bg,content):
 (out/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="{bg}"/>{content}</svg>')
def plate(bg='#fefdfa',rim='#dbe0de'):
 return f'<ellipse cx="322" cy="290" rx="172" ry="17" fill="#1d283c" opacity=".055"/><ellipse cx="320" cy="179" rx="182" ry="126" fill="{bg}" stroke="{rim}" stroke-width="3"/><ellipse cx="320" cy="179" rx="150" ry="99" fill="none" stroke="{rim}" stroke-width="2"/>'
def herb(x,y,a=0):return f'<g transform="translate({x} {y}) rotate({a})"><ellipse rx="18" ry="8" fill="#4d7955" transform="rotate(-20)"/><path d="M-15 0h30" stroke="#9db98a" stroke-width="2"/></g>'
s=plate()+ '<ellipse cx="320" cy="180" rx="139" ry="90" fill="#e6a658"/>'
for x,y,a in [(236,142,-25),(284,130,10),(340,128,-10),(390,155,30),(250,187,20),(302,180,-20),(355,181,15),(407,199,-35),(279,226,-10),(335,230,25),(370,224,-10)]:
 s+=f'<g transform="translate({x} {y}) rotate({a})"><rect x="-23" y="-14" width="46" height="28" rx="13" fill="#f2d89a" stroke="#c69043" stroke-width="2"/><path d="M-9-10V10M-1-11V11M7-10V10" stroke="#ceaa6d" stroke-width="2"/></g>'
for x,y in [(217,175),(288,153),(329,207),(378,137),(391,231),(267,249)]:s+=f'<circle cx="{x}" cy="{y}" r="8" fill="#93694a"/>'
s+=herb(312,150,-30)+herb(378,207,40)+herb(240,219,-20)
svg('gnocchis','#edf0df',s)
s=plate()
for x,y,a in [(270,153,-15),(345,190,20),(292,211,45)]:
 s+=f'<g transform="translate({x} {y}) rotate({a})"><ellipse rx="92" ry="58" fill="#bd8145"/><ellipse cx="-3" cy="-4" rx="87" ry="54" fill="#e9bd73"/><path d="M-70 4q50-65 128-7M-65 17q55-55 112-4" stroke="#d49b50" fill="none" stroke-width="4" opacity=".8"/></g>'
s+=herb(385,221,15)+'<path d="M239 150q65-35 133 8" stroke="#f8e1ae" fill="none" stroke-width="5"/>'
svg('crepes','#f8e8d1',s)
s=plate()
for x,y,a in [(247,143,-15),(343,130,15),(284,216,10),(391,205,-20)]:
 s+=f'<g transform="translate({x} {y}) rotate({a})"><circle r="55" fill="#bc7e40"/><circle r="50" cy="-3" fill="#d9aa67"/>'
 for xx,yy in [(-20,-20),(17,-25),(3,3),(-25,20),(26,16)]:s+=f'<path d="m{xx} {yy} 12-3 3 12-12 3z" fill="#67402c"/>'
 s+='</g>'
svg('cookies','#eee4ed',s)
s='<ellipse cx="320" cy="285" rx="195" ry="20" fill="#1d283c" opacity=".055"/><rect x="116" y="65" width="410" height="222" rx="23" fill="#eeede5" stroke="#c1c5bd" stroke-width="4"/>'
for y in [128,222]:
 for x in [188,277,366,455]:
  s+=f'<g transform="translate({x} {y})"><circle r="46" fill="#b87539"/><circle r="42" cy="-3" fill="#e5b46d"/><path d="M-31-10C-22-43 33-38 34-3S-22 31-23 4 22-18 17 2-1 18-3 5" fill="none" stroke="#a26030" stroke-width="8" stroke-linecap="round"/></g>'
svg('rolls','#f6e5d7',s)
s=plate()
for x,y,a in [(266,150,-17),(346,208,15)]:
 s+=f'<g transform="translate({x} {y}) rotate({a})"><rect x="-80" y="-64" width="160" height="128" rx="25" fill="#bd8741"/><rect x="-74" y="-58" width="148" height="116" rx="21" fill="#ebc06c"/>'
 for xx in range(-48,60,31):
  for yy in range(-37,50,31):s+=f'<rect x="{xx}" y="{yy}" width="22" height="22" rx="4" fill="#bc8340" stroke="#dfa84d" stroke-width="2"/>'
 s+='</g>'
svg('galettes','#e9eddf',s)
s='<ellipse cx="320" cy="300" rx="110" ry="15" fill="#1d283c" opacity=".055"/><path d="M320 202v91m-65 6h130" fill="none" stroke="#a2b9bc" stroke-width="7" stroke-linecap="round"/><path d="m204 75 116 135L436 75Z" fill="#f6fffa" stroke="#a5bec0" stroke-width="4"/><path d="m220 93 100 113 100-113Z" fill="#dfe9a2"/><path d="m262 102 36 4-6 34-35-5zM325 119l36-6 8 33-35 8z" fill="#f8ffe9" opacity=".7"/><ellipse cx="320" cy="75" rx="116" ry="14" fill="#d4dbd2" stroke="#a5bec0" stroke-width="3"/><ellipse cx="320" cy="74" rx="110" ry="9" fill="#f4f8e3"/><g transform="translate(420 92) rotate(25)"><circle r="49" fill="#70934c"/><circle r="43" fill="#e4eea0"/><path d="M0-37v74M-37 0h74m-26-26 52 52M-26 26l52-52" stroke="#f8f6cd" stroke-width="3"/></g>'
svg('margarita','#e4ede8',s)
s=plate()+ '<ellipse cx="322" cy="183" rx="140" ry="91" fill="#dfa459"/>'
for j in range(13):
 for i in range(15):
  x=202+i*16+(j%2)*7;y=111+j*11
  if ((x-322)/135)**2+((y-180)/84)**2<1:
   s+=f'<ellipse cx="{x}" cy="{y}" rx="9" ry="3" transform="rotate({(i*31+j*19)%120} {x} {y})" fill="{["#f0cf86","#d68d42","#f6d79a"][(i+j)%3]}"/>'
for x,y in [(261,142),(354,147),(310,225),(395,197)]:s+=f'<path d="m{x} {y} 26-9 13 20-30 12Z" fill="#fff4d9"/>'
s+=herb(306,146,-30)+herb(371,219,25)
svg('butternut','#f5e3d4',s)
s=plate()+ '<ellipse cx="320" cy="190" rx="133" ry="80" fill="#cfc39e"/><path d="M239 144q25-77 115-56 58 11 67 70l-10 67q-75 38-167-2z" fill="#d8a85f" stroke="#b18042" stroke-width="3"/><ellipse cx="327" cy="147" rx="82" ry="51" fill="#eec989"/><ellipse cx="329" cy="150" rx="63" ry="36" fill="#8d6949"/><ellipse cx="325" cy="159" rx="80" ry="47" fill="#e7dbb2"/>'
for x,y in [(269,151),(307,172),(352,147),(375,176)]:s+=f'<ellipse cx="{x}" cy="{y}" rx="16" ry="10" fill="#967451"/>'
for x,y in [(283,170),(337,145),(361,186),(310,147)]:s+=herb(x,y,20)
svg('vol-au-vent','#e8edf5',s)
