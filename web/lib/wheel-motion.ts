// Integrate the wheel's velocity so the animation and audio follow the same pegs.
export function wheelProgress(value: number) {
  const t = Math.max(0, Math.min(1, value));
  const ramp = 0.14;
  const coast = 0.10;
  const brake = 1 - ramp - coast;
  const distance = ramp / 2 + coast + brake / 2;

  if (t < ramp) {
    return (t - ramp / Math.PI * Math.sin(Math.PI * t / ramp)) / (2 * distance);
  }
  if (t < ramp + coast) return (ramp / 2 + t - ramp) / distance;

  const brakingTime = t - ramp - coast;
  const brakingDistance = (brakingTime + brake / Math.PI * Math.sin(Math.PI * brakingTime / brake)) / 2;
  return (ramp / 2 + coast + brakingDistance) / distance;
}
export const wheelPalette=['#2455D6','#FFD23F','#C51D55','#007F78','#6B35CD','#FF9436','#0071B8','#D52448'];
export function luminance(hex:string){
  const channels=[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
export function wheelTextColor(background:string){
  const value=luminance(background),dark=luminance('#14213D');
  return (value+.05)/(dark+.05)>=1.05/(value+.05)?'#14213D':'#FFFFFF';
}
