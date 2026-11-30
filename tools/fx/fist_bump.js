// The picture of the Bladekeeper's mercy: the knight (left) and the Bladekeeper (right) bump fists, as a COMIC PANEL (a slanted frame with speed
// lines, a white border and a drop shadow, 780x360 with transparency round it). Drawn in code: the art at 192x108, shown 4x inside the frame. Written
// to assets/Enemies/Bladekeeper/fx/fist_bump.png, which tools/bosses/bladekeeper.def.js puts in the fight.
// Usage: node tools/fx/fist_bump.js [out.png]   (then node tools/bosses/build.js bladekeeper)
const path=require("path"),fs=require("fs");
const png=require("../bosses/png.js");
const W=192,H=108,img={w:W,h:H,data:Buffer.alloc(W*H*4)};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const set=(x,y,c)=>{if(x>=0&&y>=0&&x<W&&y<H)img.data.set([...c,255],(y*W+x)*4)};
// ramps: dark -> light
const R={
 steel:["#2e2c3c","#55566a","#878e9e","#c6d0d4","#eef4f4"],
 under:["#140c10","#241418","#341e22","#46292c","#573436"],
 gold:["#4a3418","#7a5a24","#b88c34","#d8b04a","#f0d478"],
 rust:["#4a1c14","#732a1c","#98402a","#b85636","#d07048"],
 skin:["#6a2e2c","#8e4638","#b86a4c","#e0975c","#f4bc7c"],
 maroon:["#220814","#3a0e22","#561430","#701c3e","#8e2c4e"],
 cloth:["#161212","#262020","#3a3234","#50464a","#675c62"],
 scarf:["#2e2228","#44343c","#5c4a52","#766469","#8e7c80"],
};
for(const k in R)R[k]=R[k].map(hex);
// background: dim dusk gradient, dithered
const bg=["#17151d","#1f1c26","#292530","#34303b","#403b46","#4b4650"].map(hex);
const bayer=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const d=Math.hypot((x-96)/120,(y-40)/80);let v=Math.max(0,Math.min(4.99,(1-d)*6.2));const i=Math.floor(v)+((v%1)>(bayer[y%4][x%4]+.5)/16?1:0);set(x,y,bg[Math.min(5,i)])}
const L=(()=>{const v=[-.45,-.75,.5],n=Math.hypot(...v);return v.map(a=>a/n)})();
// a shape is a chain of circles [x,y,r]; shaded like a round limb, with a dark outline
function limb(pts,ramp,{bias=0,line=true}={}){
 const hit=new Map();
 for(let s=0;s<pts.length-1;s++){const [ax,ay,ar]=pts[s],[bx,by,br]=pts[s+1];const n=Math.ceil(Math.hypot(bx-ax,by-ay)*3)+1;
  for(let k=0;k<=n;k++){const t=k/n,cx=ax+(bx-ax)*t,cy=ay+(by-ay)*t,r=ar+(br-ar)*t;
   for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-r);x<=cx+r;x++){const dx=(x+.5-cx)/r,dy=(y+.5-cy)/r,q=dx*dx+dy*dy;if(q>1)continue;const z=Math.sqrt(1-q),key=y*1000+x,h=z*r;const o=hit.get(key);if(!o||h>o.h)hit.set(key,{x,y,h,n:[dx,dy,z]})}}}
 if(line)for(const p of hit.values())for(const[i,j]of[[1,0],[-1,0],[0,1],[0,-1]])if(!hit.has((p.y+j)*1000+p.x+i))set(p.x+i,p.y+j,ramp[0].map(v=>v*.45|0));
 for(const p of hit.values()){const l=p.n[0]*L[0]+p.n[1]*L[1]+p.n[2]*L[2]+bias;set(p.x,p.y,ramp[l>.93?4:l>.68?3:l>.36?2:l>.02?1:0])}
}
function stroke(pts,c){for(let s=0;s<pts.length-1;s++){const[a,b]=pts[s],[d,e]=pts[s+1];const n=Math.ceil(Math.hypot(d-a,e-b)*2);for(let k=0;k<=n;k++)set(Math.round(a+(d-a)*k/n),Math.round(b+(e-b)*k/n),c)}}

// ---- the fist bump. s = -1 mirrors a point from the left half to the right half.
const mx=(s,pts)=>pts.map(([x,y,r])=>[s>0?x:192-x,y,r]);
const arm=(s,pts,ramp,o)=>limb(mx(s,pts),ramp,o);
const crease=(s,pts,c)=>stroke(mx(s,pts),c);

// knight arm (left): upper arm, vambrace, elbow cop, pauldron, cape collar
arm(1,[[-8,72,22],[14,86,16],[28,88,12]],R.steel,{bias:-.08});
arm(1,[[28,88,12],[42,77,15],[58,64,11],[69,57,9.5]],R.steel);
arm(1,[[27,89,8.5],[28,90,8.5]],R.steel,{bias:.06});
crease(1,[[41,62],[54,80]],R.steel[0]);crease(1,[[42,61],[55,79]],R.gold[2]);
arm(1,[[-8,54,17],[10,64,18]],R.steel,{bias:.05});
arm(1,[[-8,72,13],[8,81,13]],R.steel,{bias:-.1});
crease(1,[[-2,81],[8,84],[18,80],[25,72]],R.gold[2]);
arm(1,[[-6,37,11],[13,44,7]],R.rust);
// Bladekeeper arm (right): bicep, bare forearm, maroon bracer, dark sleeve, her one pauldron
arm(-1,[[-8,72,20],[12,84,17]],R.cloth);
arm(-1,[[10,83,15],[20,89,16],[28,88,12]],R.skin);
arm(-1,[[28,88,11.5],[42,77,13.5],[58,64,9.5],[69,57,8]],R.skin,{bias:.02});
arm(-1,[[51,70,11],[60,63,10],[70,56,8.8]],R.maroon);
crease(-1,[[45,63],[57,77]],R.maroon[4]);
crease(-1,[[30,82],[40,78],[47,72]],R.skin[1]);
arm(-1,[[-8,76,19],[10,85,17]],R.cloth);crease(-1,[[19,74],[24,86],[20,99]],R.cloth[4]);
arm(-1,[[-8,54,15],[9,66,16]],R.steel);

// a fist seen from the thumb side: heel of the hand, three curled fingers ending in knuckles at x=95, thumb along the top
function fist(s,hand,base,cap,thumbTip){
 arm(s,[[68,58,9],[72,55,10]],hand,{bias:-.06});                 // wrist
 arm(s,[[76,52,11.5],[84,50,12.5]],hand,{bias:-.04});            // hand
 for(const[y,x,r]of[[43,91.2,4.3],[50.8,91.5,4.4],[58.4,89.8,4]]){
  arm(s,[[x-12,y+1,r-.4],[x-1,y,r]],base,{bias:.02});            // finger, folded back from the knuckle
  arm(s,[[x-1.6,y,r],[x,y,r]],cap,{bias:.06});                   // knuckle
 }
 arm(s,[[73,53,6.8],[76,42,5.8],[83,37,4.8]],hand,{bias:.1});    // thumb
 arm(s,[[83,37,4.6],[90,36.5,3.6]],thumbTip,{bias:.08});
}
fist(1,R.gold,R.gold,R.steel,R.steel);
fist(-1,R.maroon,R.skin,R.maroon,R.skin);
crease(1,[[68,51],[70,66]],R.gold[0]);crease(1,[[67,51],[69,66]],R.gold[3]);   // gauntlet cuff

// the impact, above and below where the knuckles meet
for(const[a,b,c,d]of[[96,29,96,17],[88,29,83,21],[104,29,109,21],[96,68,96,79],[88,67,83,75],[104,67,109,75]])stroke([[a,b],[c,d]],hex("#f6e6b0"));
// ---- the comic panel: a slanted frame cut out of the picture, with speed lines, a white border, a black edge and a drop shadow
const PW=780,PH=360,S=4,AX=96,AY=49,o=Buffer.alloc(PW*PH*4);
const Q=[[20,30],[752,10],[764,318],[10,338]];
const segDist=(px,py,[ax,ay],[bx,by])=>{const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));return Math.hypot(px-ax-t*dx,py-ay-t*dy)};
const sd=(x,y)=>{let inside=false,d=1e9;for(let i=0,j=3;i<4;j=i++){const[a,b]=Q[i],[c,e]=Q[j];if((b>y)!==(e>y)&&x<(c-a)*(y-b)/(e-b)+a)inside=!inside;d=Math.min(d,segDist(x,y,Q[i],Q[j]))}return inside?-d:d};
const put=(x,y,c)=>o.set(c,(y*PW+x)*4);
// speed lines: thin wedges pointing at where the knuckles meet, only near the frame's edges
let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
const rays=Array.from({length:46},(_,i)=>({a:(i+rand()*0.7)/46*Math.PI*2-Math.PI,w:0.006+rand()*0.014,r:0.62+rand()*0.3}));
for(let y=0;y<PH;y++)for(let x=0;x<PW;x++){
 const d=sd(x+.5,y+.5);
 if(d>9){ if(sd(x+.5-10,y+.5-12)<=9) put(x,y,[0,0,0,120]); continue; }       // drop shadow
 if(d>5){put(x,y,[14,10,12,255]);continue;}                                  // black edge
 if(d>-5){put(x,y,[244,240,228,255]);continue;}                              // white border
 if(d>-8){put(x,y,[14,10,12,255]);continue;}                                 // inner line
 const ax=Math.max(0,Math.min(W-1,Math.floor(AX+(x-PW/2)/S))),ay=Math.max(0,Math.min(H-1,Math.floor(AY+(y-PH/2+6)/S)));
 const k=(ay*W+ax)*4;let c=[img.data[k],img.data[k+1],img.data[k+2],255];
 const gx=(x-PW/2)/(PW/2),gy=(y-PH/2)/(PH/2),rr=Math.hypot(gx,gy),an=Math.atan2(gy,gx);
 for(const q of rays){let da=Math.abs(an-q.a);if(da>Math.PI)da=2*Math.PI-da;if(rr>q.r&&da<q.w*(rr-q.r)/(1.1-q.r)){c=[246,230,176,255];break;}}
 put(x,y,c);
}
const out=process.argv[2]||path.join(__dirname,"../../assets/Enemies/Bladekeeper/fx/fist_bump.png");
fs.mkdirSync(path.dirname(out),{recursive:true});
png.encode({w:PW,h:PH,data:o},out);
