# Generates the original OrthoSG proximal-femur schematic (child, AP view) used on /about.html.
import math, sys
O = ("M252 560L252 352C254 300 268 252 281 216C289 194 293 176 288 161C282 146 263 146 253 159"
     "C245 170 236 180 222 181C206 182 194 166 184 153L136 243C156 258 174 268 186 296"
     "C193 310 187 324 181 334C175 345 181 356 193 359L194 430L192 556L206 548L222 562L238 550L252 560Z")
EPI = "M178 150A50 50 0 1 0 130 240Z"        # capital femoral epiphysis
PHY = "M178 150L130 240L136 243L184 153Z"     # capital physis (cartilage gap)
GTP = "M252 182C262 190 276 197 290 196"      # greater trochanteric apophyseal physis
def line(p0,c1,c2,p1): return f"M{p0[0]} {p0[1]}C{c1[0]} {c1[1]} {c2[0]} {c2[1]} {p1[0]} {p1[1]}"
tr=[]
# primary compressive group: medial calcar -> superior neck towards physis
for i in range(7):
    y=372-i*12; x=192-i*0.6
    tx=146+i*6; ty=222-i*10
    tr.append(line((x,y),(x-4,y-40),(tx+20,ty+30),(tx,ty)))
# primary tensile group: lateral cortex below trochanter -> arching over neck
for i in range(6):
    y=330-i*14; x=254+i*2
    tr.append(line((x,y),(x-10,y-70),(180-i*4,170+i*6),(150+i*4,236-i*8)))
TRM=" ".join(tr); tr=[]
# epiphyseal radiating trabeculae
cx,cy=141,172
for a in range(0,360,20):
    r=math.radians(a); tr.append(f"M{cx+8*math.cos(r):.0f} {cy+8*math.sin(r):.0f}L{cx+44*math.cos(r):.0f} {cy+44*math.sin(r):.0f}")
TRE=" ".join(tr)
CANAL="M208 420C207 470 207 520 207 548M236 420C237 470 237 520 237 548"
def svg(idp="f", cls="femur", title="Figure 1. Proximal femur of a child, front view, schematic.", interactive=False):
    rid=lambda n:f'{idp}-{n}'
    return f'''<svg class="{cls}" viewBox="50 110 270 470" role="img" aria-labelledby="{rid('t')}" xmlns="http://www.w3.org/2000/svg">
<title id="{rid('t')}">{title}</title>
<defs>
<clipPath id="{rid('cm')}"><path d="{O}"/></clipPath>
<clipPath id="{rid('ce')}"><path d="{EPI}"/></clipPath>
</defs>
<g class="r r-dia" data-r="dia"><path clip-path="url(#{rid('cm')})" d="M150 430H300V610H150Z"/></g>
<g class="r r-met" data-r="met"><path clip-path="url(#{rid('cm')})" d="M100 140L187 152L252 182C262 190 276 197 300 196V430H100Z"/></g>
<g class="r r-apo" data-r="apo"><path clip-path="url(#{rid('cm')})" d="M230 120H300V196C276 197 262 190 252 182L230 170Z"/></g>
<g class="r r-epi" data-r="epi"><path d="{EPI}"/></g>
<g class="r r-phy" data-r="phy"><path d="{PHY}"/></g>
<g class="tr"><path clip-path="url(#{rid('cm')})" d="{TRM}"/><path clip-path="url(#{rid('ce')})" d="{TRE}"/></g>
<path class="ink" d="{O}"/><path class="ink" d="{EPI}"/><path class="ink thin" d="{CANAL}"/><path class="ink dash" d="{GTP}"/>
</svg>'''
if __name__=="__main__": print(svg())

# label layer: anchor on region, leader line, text. side: L/R
LABELS=[("epi","Epiphysis",(112,168),(14,140),"L"),
        ("phy","Physis",(150,205),(14,262),"L"),
        ("apo","Apophysis",(282,178),(350,140),"R"),
        ("met","Metaphysis",(232,262),(350,280),"R"),
        ("dia","Diaphysis",(222,470),(350,452),"R")]
def svg_labelled(idp, title, numbered=False, interactive=False):
    base=svg(idp,"femur",title)
    base=base.replace('viewBox="50 110 270 470"','viewBox="-72 110 524 470"')
    g=[]
    for i,(k,name,a,t,side) in enumerate(LABELS):
        num=f"{i+1:02d}" if numbered else ""
        mid=(t[0]-6 if side=="R" else t[0]+6, t[1])
        tx=t[0] if side=="R" else t[0]
        anchor="start" if side=="R" else "end"
        tx = t[0] if side=="R" else t[0]+0
        label=(f'<tspan class="n">{num}</tspan> ' if num else "")+name
        if side=="L": label=name+(f' <tspan class="n">{num}</tspan>' if num else "")
        g.append(f'<g class="lb lb-{k}" data-r="{k}"><circle cx="{a[0]}" cy="{a[1]}" r="3"/>'
                 f'<path d="M{a[0]} {a[1]}L{mid[0]} {mid[1]}"/>'
                 f'<text x="{tx+(4 if side=="R" else -4)}" y="{t[1]+4}" text-anchor="{anchor}">{label}</text></g>')
    return base.replace("</svg>",'<g class="labels" aria-hidden="true">'+"".join(g)+"</g></svg>")
