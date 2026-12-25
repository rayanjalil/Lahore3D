/** which plans have a model, how close the full version appears, and extra sites that are not a single building */
/** extra ground kept free of ordinary buildings: centre x,z, half width, half depth, yaw, trees too?, also houses that only touch it? */
export const CLEAR: [number, number, number, number, number, boolean, boolean?][] = [
  [-817.7, -5803.6, 92, 26, -.701, true], [-858.9, -5754.7, 32, 9, -.701, true], // station platforms and forecourt
  [-1258.5, -3278.1, 62, 58, 2.88, false], [-1247.3, -3321.4, 13, 16, 2.88, true], [-1269.7, -3234.8, 13, 16, 2.88, true], // library lawns
  [-904.7, -3538.8, 62, 52, 0, false], [-905, -3478, 11, 16, 0, true], [-2364, -3846, 14, 20, 1.994, true], [-3491, -4834, 22, 13, 3.098, true], [-3052, -4512, 60, 62, 0, false], [-3000, -4522, 16, 14, 1.32, true],
  [-1864, -3953, 26, 24, -.577, true], [-1820, -3855, 50, 50, -.76, false], [-3364, -4760, 12, 10, 2.761, true], [-3748, -4850, 14, 12, 2.852, true], [-2655, -4473, 14, 14, 0, true],
  [-7480, 6321, 26, 24, -.26, true], [936, 6113, 26, 22, -.625, true], [-220, 5490, 22, 14, -.394, true], [-3373, -7485, 62, 62, 0, true],
  [3490.1, 4238.7, 25.5, 15.5, 2.439, true, true], [3292.9, 4681.4, 23, 25, .355, true, true], // café row and party house in DHA
];
export const MARKS: Record<string, { near?: number; at?: [number, number]; name?: string; walls?: boolean; street?: number }> = {
  minar: { near: 480 }, badshahi: { near: 460 }, alamgiri: {}, hazuri: { near: 260 }, naulakha: { near: 220 }, roshnai: {}, samadhi: {}, shahburj: { near: 260 }, sheesh: { near: 260 }, akbari: {}, darbar: { near: 460 }, delhigate: { near: 340 }, historymuseum: {}, wazirkhan: {},
  assembly: {}, cathedral: {}, governor: { near: 320 }, gpo: {}, library: { near: 420 }, museum: {}, sacredheart: {}, tollinton: { near: 340 }, townhall: { near: 320 }, wapda: { near: 420 }, arfa: { near: 460 }, emporium: { near: 420 }, liberty: { near: 340 }, pace: { near: 320 }, packages: { near: 440 }, station: { near: 420 },
  fortwalls: { at: [-2870, -7010], name: 'Lahore Fort', walls: true, near: 640 }, foodstreet: { at: [-3165, -6893], name: 'Fort Road Food Street', street: 100, near: 280 },
  pine: { at: [3490.1, 4238.7], name: 'Pine Café Row', near: 300 }, party: { at: [3292.9, 4681.4], name: 'House Party', near: 300 },
};
