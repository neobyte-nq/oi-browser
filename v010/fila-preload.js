// v0.10 · In fiecare fila: doar butoanele inapoi / inainte ale mouse-ului (butoanele 4 si 5).
// Nu expune nimic paginii; ruleaza separat de scripturile site-ului.
const { ipcRenderer } = require('electron');
window.addEventListener('mouseup', (e) => {
  if (e.button === 3) { e.preventDefault(); ipcRenderer.send('mouse-nav', -1); }
  if (e.button === 4) { e.preventDefault(); ipcRenderer.send('mouse-nav', 1); }
}, true);
