import { Kit, type MarkMsg, type Plan } from './kit';
import { minar } from './minar';
import { badshahi } from './badshahi';
import { alamgiri, fortwalls, hazuri, naulakha, roshnai, samadhi, shahburj, sheesh } from './fort';
import { akbari, darbar, delhigate, historymuseum, wazirkhan } from './old';
import { assembly, cathedral, governor, gpo, library, museum, sacredheart, tollinton, townhall, wapda } from './mallroad';
import { arfa, emporium, foodstreet, liberty, pace, packages, station } from './modern';
import { metro } from './metro';
import { party, pine } from './dha';
export const BUILD: Record<string, (k: Kit) => void> = { minar, badshahi, alamgiri, fortwalls, hazuri, naulakha, roshnai, samadhi, shahburj, sheesh, akbari, darbar, delhigate, historymuseum, wazirkhan, assembly, cathedral, governor, gpo, library, museum, sacredheart, tollinton, townhall, wapda, arfa, emporium, foodstreet, liberty, pace, packages, station, pine, party };
export function buildMark(P: Plan, lod: number, T: (x: number, z: number) => number): MarkMsg | null { const f = BUILD[P.id] ?? (P.id.startsWith('ol:') ? metro : undefined); if (!f) return null; const k = new Kit(P, lod, T); f(k); return k.done(); }
