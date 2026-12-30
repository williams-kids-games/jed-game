// save.js: remembers progress on this device. If the browser blocks storage, the game still plays, it just forgets.
const KEY = 'sneaky-babies-save-v2';
const fresh = () => ({ beaten: false, crew: ['leader', 'follower'], best: 0, at: null, seen: {} });   // at: the room you reached
export let save = read();
function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.crew)) return { ...fresh(), ...d };
  } catch (e) { /* storage blocked or damaged: start fresh */ }
  return fresh();
}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* no storage here */ } }
export function eraseSave() { save = fresh(); persist(); }
export function hasProgress() { return save.beaten || !!save.at; }
