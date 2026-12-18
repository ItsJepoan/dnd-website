import { presets } from "./portraitPresets";
export function Portrait({image}: {image:string}) {
  if (image.startsWith("data:image/jpeg;base64,")) return <img alt="" src={image}/>;
  const i = presets.indexOf(image);
  if (i<0) return <svg viewBox="0 0 100 100" aria-hidden="true">
    <path fill="#19161a" d="M3 100Q6 79 32 74L38 64Q31 59 30 49Q23 45 26 36L25 25Q30 9 50 9Q73 9 75 29L74 36Q77 46 70 49Q69 59 62 64L68 74Q94 79 97 100Z"/>
  </svg>;
  const color=["#327567","#956036","#695595","#9c3942"][i];
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill={color}/>
    <circle cx="50" cy="45" r="38" fill="#ffdb96"/>
    <path fill="#201924" d="M0 100L5 82 25 70 18 58Q19 22 50 6Q81 22 82 58L75 70 95 82 100 100Z"/>
    <path fill={color} d="M19 58Q23 21 50 6Q79 23 81 58L50 27ZM0 100L5 82 24 72 50 93 76 72 95 82 100 100Z"/>
    <path fill="#fff1ad" d="M32 46L46 50Q37 56 32 46M68 46L54 50Q63 56 68 46"/>
    {i===0&&<path stroke="#422b24" strokeWidth="4" fill="none" d="M33 35L14 17 12 3M14 17L4 13M67 35L86 17 88 3M86 17L96 13"/>}
    {i===1&&<path fill="#eaba65" d="M18 10L40 29 50 14 60 29 82 10 71 40 56 41 50 70 44 41 29 40Z"/>}
    {i===2&&<path fill="#fff2ca" d="M41 15Q50 29 59 15Q50 40 41 15M28 52Q50 86 72 52L61 81 50 88 39 81Z"/>}
    {i===3&&<path fill={color} d="M27 62L50 54 73 62 50 85Z"/>}
    <path fill="#f3c274" d="M50 84L56 90 50 98 44 90Z"/>
  </svg>
}
