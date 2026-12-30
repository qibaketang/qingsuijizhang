import React from 'react'
/** Small, resolution-independent botanical plates for the three account covers. */
export function Garden({variant='home'}:{variant?:'home'|'asset'|'profile'}){
  const pid=React.useId().replace(/:/g,'')
  const names=['#275d51','#477c67','#78a388','#a3b68b','#538f7b','#30564f','#85af92']
  const leaf=(x:number,y:number,a:number,s:number,c:number,w=1)=>
    <g key={[x,y,a,s].join('/')} transform={'translate('+x+' '+y+') rotate('+a+') scale('+(s*w)+' '+s+')'}>
      <path d="M0 3C-36-30-25-87-3-107C12-120 36-42 0 3" fill={names[c]}/>
      <g fill="none" stroke={c===0||c===5?'#bed4bb':'#2b594c'} strokeOpacity=".56" strokeWidth="1.35" strokeLinecap="round">
        <path d="M0 0 Q-8-45-3-104"/>
        {c%2?<path d="M-9-9Q-26-61-7-103 M-15-22 Q-28-63-11-97 M5-8 Q19-53 0-104 M10-20Q25-62 4-97"/>:
          <path d="M-5-74l-10-11 M-5-58l-15-17 M-5-38l-16-20 M-2-19l-16-20 M-5-65L8-85 M-5-48l19-26 M-4-30l20-30 M-2-14l17-28"/>}
      </g>
    </g>
  const flower=(x:number,y:number,s:number,col:string)=><g transform={'translate('+x+' '+y+') scale('+s+')'}>
    {[0,72,144,216,288].map(a=><g key={a} transform={'rotate('+a+')'}><ellipse cx="0" cy="-8.3" rx="4.2" ry="9" fill={col}/><path d="M0-1L-1-12" stroke="#916366" strokeOpacity=".3" strokeWidth=".9"/></g>)}<circle r="3.4" fill="#d6a556"/>
  </g>
  const sprig=(x:number,y:number,s:number)=> <g transform={'translate('+x+' '+y+') scale('+s+')'} stroke="#567f5f" fill="#a4b483" strokeLinecap="round">
    <path d="M0 10 Q0-44-44-87" strokeWidth="2" fill="none"/>
    {[0,1,2,3].map(i=><g key={i} transform={'translate('+(-3-i*i*2)+' '+(-13-i*17)+') rotate('+(-i*8)+')'} stroke="none">
      <path d="M0 0Q-21-5-25-18Q-9-16 0 0"/><path d="M0 0Q-4-19 8-26Q11-10 0 0"/>
    </g>)}
  </g>
  const cluster=<g>
    {leaf(691,244,-36,1.14,4,1.6)}{leaf(694,212,8,1.32,2,1.4)}
    {leaf(667,230,-16,1.6,1,1.08)}{leaf(645,251,-39,1.36,6,1.35)}
    {leaf(717,264,-9,1.73,5,1.1)}{leaf(659,264,11,1.45,4,1.4)}
    {leaf(620,264,-21,1.22,1,1.22)}{leaf(583,267,-41,1.21,4,1.38)}
    {leaf(569,258,-18,.78,2,1.2)}{leaf(548,258,-5,.98,0,1.32)}
    {leaf(518,248,-29,.68,1,1.17)}{leaf(488,250,-7,.82,6,1.15)}
    {leaf(446,263,-33,.67,5,1.5)}{leaf(430,280,-13,.88,1,1.25)}
    {sprig(486,262,.79)}{sprig(570,246,.95)}
    {leaf(621,266,16,1.22,0,1.44)}{leaf(681,267,42,1.33,4,1.24)}
    {leaf(693,271,-12,1.09,5,1.74)}{leaf(575,278,-31,.87,5,1.3)}
    {leaf(506,274,28,.74,2,1.23)}{leaf(426,273,21,.84,0,1.1)}
    {flower(594,148,.95,'#e9b5a5')}{flower(535,230,1,'#eeb3a0')}{flower(636,221,.56,'#fff9e6')}
    <g fill="#ad7c70" opacity=".82"><circle cx="391" cy="209" r="2.1"/><circle cx="379" cy="187" r="2.6"/><circle cx="373" cy="206" r="1.7"/><circle cx="386" cy="225" r="1.6"/></g>
    <g stroke="#657b4d" strokeWidth="2.5" fill="none" strokeLinecap="round"><path d="M457 182q-17-7-25-22m13 15q-11 2-19-9m17 7q1-12-6-16m121 33q-4-20-25-25m12 6q-9 6-17 2m15-4q-2-9-9-11"/></g>
  </g>
  if(variant==='home')return <svg className="garden garden-home" viewBox="363 35 317 225" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">{cluster}</svg>
  return <svg className={'garden garden-'+variant} viewBox={variant==='asset'?'0 65 680 195':'0 0 680 260'} preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={pid+'air'} x2="1" y2="1"><stop stopColor="var(--sky)"/><stop offset="1" stopColor="var(--mist)"/></linearGradient></defs>
    <path d="M0 0h680v270H0Z" fill={variant==='profile'?'#f9fcfb':'url(#'+pid+'air)'}/>
    {variant==='profile'?<>
      <path d="M0 147Q118 139 264 205T543 180Q613 147 680 170V270H0" fill="#d6e7e2"/>
      <path d="M0 183Q131 147 280 214Q371 254 552 209T680 187V267H0" fill="#e7f1ed"/>
      <g transform="translate(0 10) scale(.41 .44) translate(0 303)"><g transform="translate(680 0) scale(-1 1)">{cluster}</g></g>
      <g transform="translate(246 54) scale(.64 .82)">{cluster}{flower(570,218,.95,'white')}{flower(476,233,.76,'white')}</g>
      <g transform="translate(84 204) scale(-.8 .8)">{sprig(0,24,.94)}{flower(9,14,1,'white')}</g>
    </>:<>
      <path fill="#9ab8b2" opacity=".13" d="M0 232Q42 180 96 204T225 198T340 208C383 235 441 156 480 123Q521 88 550 124Q598 174 680 136V270H0Z"/>
      <path fill="#759e95" opacity=".08" d="M0 208Q32 188 79 230C108 252 163 184 221 224Q256 249 293 229C335 202 386 235 467 176T680 217V270H0Z"/>
      <path fill="#779989" opacity=".06" d="M0 239C55 215 139 260 231 246S363 190 417 229Q516 263 680 227V270H0Z"/>
      {<><g transform="translate(364 115) scale(.47 .58)">{cluster}</g><g transform="translate(254 127) scale(-.39 .55)">{cluster}</g><g transform="translate(302 64) rotate(58) scale(.55)" opacity=".58">{sprig(0,17,.87)}</g>{flower(25,67,.68,'#e0b8a9')}</>}
    </>}
  </svg>
}
export function ReceiptArt({small=false}:{small?:boolean}){
  return <svg className={'receipt-art'+(small?' small':'')} viewBox="0 0 200 176" aria-hidden="true">
    <path fill="#ecefee" d="M18 114C0 87 38 53 47 25S104 11 139 43Q213 84 165 123Q127 155 74 158Q38 163 18 114"/>
    <path fill="#dfe5e3" d="M46 63Q67 43 101 94L80 161Q51 176 44 135Q28 93 46 63"/>
    <g stroke="#293b36" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" fill="white">
      <path d="M74 100Q81 120 123 100Q148 100 151 72Q159 63 164 76L161 92Q169 67 176 79L171 100Q183 79 186 95Q181 149 123 147Q74 142 62 128Q49 109 61 93Z"/>
      <path d="M52 20L117 14Q127 14 128 23Q127 71 150 91Q157 103 145 109L73 115Q60 114 61 99Q66 86 71 93Q61 68 52 20Z"/>
      <path d="M58 93Q56 118 71 115Q90 110 70 92Z"/>
      <path d="M76 124Q100 105 133 122Q140 97 152 114Q163 127 150 145Q129 163 81 150Q53 139 58 109"/>
    </g>
    <g stroke="var(--brand)" strokeDasharray="3 3" strokeWidth="1.8" fill="var(--soft)" transform="rotate(-5 97 57)"><rect x="70" y="36" rx="5" width="48" height="12"/><rect x="76" y="58" rx="5" width="48" height="12"/></g>
    <path fill="var(--brand)" d="M34 21l3 6 6 3-6 3-3 6-3-6-6-3 6-3ZM23 65l2 4 5 2-5 2-2 5-3-5-4-2 4-2ZM157 29l4 8 8 4-8 4-4 8-4-8-8-4 8-4Z"/>
  </svg>
}
export function Mark({size=42}:{size?:number}){
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="3" rx="17" width="56" height="58" fill="var(--brand)"/><path d="M21 16h23a3 3 0 0 1 3 3v29H22a6 6 0 0 1-6-6V21a5 5 0 0 1 5-5Z" fill="white"/><path d="M19 43q1-3 5-3h23v8H24q-5 0-5-5" fill="var(--soft)"/><path d="M32 37Q22 34 22 24Q32 24 32 37M32 37Q32 21 43 21Q43 32 32 37" fill="var(--brand)"/></svg>
}
