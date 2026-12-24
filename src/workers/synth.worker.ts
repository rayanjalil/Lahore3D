// Builds every generated sound away from the game thread, most needed first.
import * as S from '../audio/synth';
const put = (id: string, d: Float32Array<ArrayBuffer>, a = 0, b = 0) => (postMessage as any)({ id, d: [d], a, b }, [d.buffer]);
onmessage = (e: MessageEvent) => {
  const sr = e.data as number; put('tick', S.tick(sr)); for (const k of ['road', 'stone', 'grass', 'dirt', 'metal', 'wet'] as S.Floor[]) for (let i = 0; i < 6; i++) put(`step-${k}-${i}`, S.step(sr, k, i + 1));
  put('wind', S.wind(sr, 4)); put('tyre', S.tyres(sr)); for (const k of ['bike', 'rickshaw', 'car', 'small', 'diesel', 'truck', 'bus']) { const m = S.MOTORS[k]; put(`${k}-idle`, S.motor(sr, m, m.idle, 3, 2.2)); put(`${k}-run`, S.motor(sr, m, m.run, 5, 1.7)); }
  const H = (id: string, n: number[], o: Parameters<typeof S.horn>[2]) => { const q = S.horn(sr, n, o); put('horn-' + id, q.d, q.a, q.b); };
  H('car', [412, 518], { buzz: .72, form: [[1250, 1.4], [2700, 1.1]] }); H('bike', [472], { buzz: .5, form: [[1500, 1.8], [3300, 1.5]], bend: .05 }); H('truck', [196, 247, 294], { buzz: .66, form: [[900, 1.6], [2100, .9]] }); H('train', [277, 330, 415], { buzz: .6, form: [[1000, 1.5], [2300, .8]], bend: .02 });
  put('horn-pressure', S.pressure(sr, [[392, .11], [523, .11], [392, .11], [523, .11], [440, .11], [587, .11], [440, .11], [587, .34]])); put('horn-bell', S.bell(sr)); put('door', S.shut(sr)); put('crash', S.crash(sr)); put('shutter', S.snap(sr)); put('cash', S.notes(sr)); put('munch', S.munch(sr)); put('sip', S.sip(sr)); put('hooves', S.hooves(sr)); put('skid', S.skid(sr)); put('start-car', S.starter(sr, false)); put('start-bike', S.starter(sr, true)); put('brakes', S.brakes(sr)); put('rain', S.rainfall(sr, 2)); put('patter', S.patter(sr)); put('thunder', S.thunder(sr, 9));
  for (const [id, q] of [['ir-street', S.room(sr, .9, 2600)], ['ir-room', S.room(sr, .55, 5200, 5)], ['ir-hall', S.room(sr, 2.7, 4200, 8)]] as [string, Float32Array<ArrayBuffer>[]][]) (postMessage as any)({ id, d: q }, q.map(x => x.buffer)); (postMessage as any)({ id: '', d: [] });
};
