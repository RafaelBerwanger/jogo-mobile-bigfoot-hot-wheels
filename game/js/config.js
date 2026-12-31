// ─────────────────────────────────────────────────────────────
//  GARAGEM: cada carrinho é uma entrada desta lista.
//  Para pôr um carrinho novo: copie um bloco, mude nome, cores,
//  forma ("pickup" ou "suv") e escolha/crie a pintura em truck.js.
// ─────────────────────────────────────────────────────────────
export const CARS=[
  {id:'bigfoot',name:'Bigfoot',mine:true,note:'O carrinho da família, feito a partir das fotos',body:'pickup',paint:'bigfoot',color:'#1650a0',rim:'#d9cfb6',tape:true,power:1.04,grip:1.02,weight:1},
  {id:'vulcao',name:'Vulcão',note:'Forte nas subidas',body:'suv',paint:'flames',color:'#15161a',rim:'#c8cacf',power:1.08,grip:.97,weight:1.08},
  {id:'jacare',name:'Jacaré',note:'Gruda no chão',body:'pickup',paint:'claws',color:'#2f7d1f',rim:'#e6b422',power:.98,grip:1.08,weight:1},
  {id:'trovao',name:'Trovão',note:'Leve e saltador',body:'suv',paint:'bolt',color:'#f0b400',rim:'#22242a',power:1.03,grip:1,weight:.93},
];
// Pistas: pontos [x,z] de um circuito fechado. features: obstáculos em t (0..1 da volta).
export const TRACKS=[
  {id:'floresta',name:'Serra da Lama',desc:'Floresta com poças e troncos',laps:2,sky:'day',seed:11,width:14,
   layers:['grass','dirt','mossy'],tint:[[.72,.80,.62],[.62,.52,.44],[.95,.95,.95]],wet:1,horizon:5,
   sun:{i:5.2,c:'#fff0d8'},env:1.15,skyGain:.95,fog:['#b9c9d6',.0019],exposure:1.0,farol:220,grade:[[.97,1.0,1.04],[1.03,1.01,.96]],dust:[.34,.27,.2],
   relief:{a:9,f:.0085,mount:80},grass:{n:9000,c1:'#5c6f28',c2:'#a3a24a',h:.55},trees:{n:420,kinds:[0,1,2,3],w:[.42,.3,.2,.08]},rocks:60,
   pts:[[-120,20],[-128,-60],[-85,-120],[-20,-105],[15,-60],[60,-50],[95,-100],[140,-75],[135,0],[90,40],[100,95],[60,135],[-5,120],[-30,65],[-75,75],[-105,70]],
   features:[{t:.10,k:'whoops',n:4,h:.6},{t:.235,k:'table',h:2.5},{t:.40,k:'cars',h:2.1,n:4},{t:.55,k:'table',h:3},{t:.70,k:'cars',h:1.9,n:3},{t:.83,k:'whoops',n:5,h:.65}]},
  {id:'deserto',name:'Cânion do Sol',desc:'Areia, rocha e saltos enormes',laps:2,sky:'sunset',seed:29,width:16,
   layers:['sand','dirt','rock'],tint:[[.98,.74,.56],[1.0,.70,.50],[1.2,.72,.5]],strata:1,wet:0,
   sun:{i:3.4,c:'#ffb27a',el:15},env:.95,skyGain:1.1,fog:['#c99484',.0026],exposure:.95,farol:380,grade:[[1.0,.97,1.05],[1.05,1.0,.93]],dust:[.72,.48,.33],
   relief:{a:10,f:.0075,mount:95,mesa:1},grass:{n:3200,c1:'#7a6236',c2:'#c0a065',h:.6},trees:{n:0},rocks:190,
   pts:[[-130,0],[-120,-75],[-65,-120],[-25,-70],[25,-65],[50,-125],[115,-120],[140,-50],[90,-10],[70,40],[125,80],[95,130],[20,125],[-25,75],[-70,125],[-125,95]],
   features:[{t:.09,k:'table',h:3},{t:.21,k:'cars',h:2.4,n:5},{t:.36,k:'whoops',n:5,h:.7},{t:.50,k:'table',h:3.6},{t:.66,k:'cars',h:2.2,n:4},{t:.82,k:'table',h:3}]},
  {id:'neve',name:'Montanha Gelada',desc:'Neve funda que escorrega',laps:2,sky:'winter',seed:47,width:15,snow:1,grip:.72,
   layers:['snow','dirt','mossy'],tint:[[.86,.89,.95],[.95,.92,.90],[.75,.78,.85]],wet:.5,
   sun:{i:2.6,c:'#ffd9ae',el:16},env:.95,skyGain:1.08,fog:['#b9c4d2',.0032],exposure:.72,farol:380,grade:[[.95,.99,1.07],[1.04,1.0,.95]],dust:[.9,.93,.98],
   relief:{a:11,f:.008,mount:105},grass:{n:1500,c1:'#7d6a48',c2:'#b9a47c',h:.45},trees:{n:430,kinds:[0,1],w:[.55,.45]},rocks:70,
   pts:[[-125,30],[-135,-45],[-95,-110],[-40,-125],[-10,-75],[40,-65],[70,-120],[130,-105],[135,-30],[85,0],[60,50],[110,95],[70,140],[0,130],[-20,80],[-60,60],[-90,100],[-125,85]],
   features:[{t:.12,k:'table',h:2.6},{t:.28,k:'cars',h:2.1,n:4},{t:.45,k:'whoops',n:4,h:.6},{t:.60,k:'table',h:3.2},{t:.78,k:'cars',h:2,n:3}]},
  {id:'arena',name:'Arena Noturna',desc:'Estádio cheio para o show',laps:4,sky:'night',seed:63,width:14,arena:{a:92,b:60},
   layers:['dirt','dirt','rock'],tint:[[.60,.45,.35],[.52,.38,.29],[.7,.6,.5]],wet:.35,
   sun:{i:3.1,c:'#e9f1ff',dir:[.45,.8,.4]},env:1.0,skyGain:2.2,fog:['#10131c',.0042],exposure:.95,farol:420,grade:[[.95,.98,1.08],[1.02,1.01,.98]],dust:[.42,.34,.27],
   relief:{a:0,f:.01,mount:0},grass:{n:0},trees:{n:0},rocks:0,
   pts:[[-72,0],[-60,-34],[-20,-42],[25,-40],[62,-32],[73,0],[60,33],[20,42],[-25,40],[-60,34]],
   features:[{t:.20,k:'cars',h:2.2,n:4},{t:.38,k:'whoops',n:3,h:.6},{t:.66,k:'table',h:2.8},{t:.86,k:'whoops',n:3,h:.55}],
   show:[{x:0,z:0,yaw:0,k:'cars',h:2.7,n:6}]},
  // Circuito urbano: tudo desenhado por código (cidade.js e procedural.js). cidade:1 liga asfalto, espelho d'água e guard-rail.
  {id:'cidade',name:'Avenida Molhada',desc:'Asfalto que reflete a cidade',laps:2,seed:82,width:18,cidade:1,grip:1,postes:.9,
   layers:['grama','concreto','concreto'],tint:[[.8,.85,.75],[.8,.8,.8],[.8,.8,.8]],wet:0,
   sun:{i:4.2,c:'#ffc08a',dir:[.62,.42,-.66]},env:1.0,fog:['#c4a596',.0027],exposure:.92,dust:[.78,.79,.82],farol:380,
   sombra:{r:62,f:40,d:230},grade:[[.96,.99,1.07],[1.05,1.0,.94]],
   relief:{a:0,f:.01,mount:0},grass:{n:0},trees:{n:1,kinds:[2,3],w:[.6,.4]},rocks:0,
   pts:[[-130,-25],[-130,-90],[-100,-125],[-25,-125],[10,-95],[15,-50],[50,-25],[105,-25],[135,5],[135,85],[100,120],[35,120],[0,90],[-20,60],[-60,50],[-95,75],[-130,45]],
   features:[{t:.235,k:'table',h:2.3},{t:.39,k:'cars',h:2,n:4},{t:.63,k:'table',h:2.7},{t:.81,k:'cars',h:2,n:3}]},
];
