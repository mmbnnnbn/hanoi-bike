// Loads files from assets/. Phone networks drop a request now and then, so each file gets three tries.
const patient = async (load) => { for (let i = 1; ; i++) try { return await load(); } catch (error) { if (i === 3) throw error; await new Promise((r) => setTimeout(r, i * 500)); } };
export const file = (name, folder = 'assets') => patient(async () => { const r = await fetch(`${folder}/${name}`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r; });
export const image = (name) => patient(async () => { const i = new Image(); i.src = `assets/${name}.webp`; await i.decode(); return i; });
