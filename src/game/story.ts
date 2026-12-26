// The story and the side quests, as plain data: who stands where, what they say, and what you have to do.
// Lines spoken by people are recorded, so the English text here must match tools/voices/lines.txt exactly.
import type { LookId } from '../actors/looks';
import type { Tone } from '../audio/voices';
export interface Cast { name: string; role: string; look: LookId; seed: number; tone: Tone }
export const CAST = {
  bashir: { name: 'Chacha Bashir', role: 'your Dada’s oldest friend', look: 'baba', seed: .41, tone: 'o' },
  karim: { name: 'Ustad Karim', role: 'cook, and very sure of it', look: 'uncle2', seed: .23, tone: 'p' },
  nazir: { name: 'Ustad Nazir', role: 'kite maker', look: 'baba2', seed: .67, tone: 'o' },
  bano: { name: 'Bano Apa', role: 'bookseller', look: 'dadi', seed: .52, tone: 'a' },
  billu: { name: 'Billu', role: 'fastest rickshaw in Lahore, he says', look: 'tee', seed: .88, tone: 'p' },
  mithu: { name: 'Seth Mithu', role: 'owns 40 tea shops, none of them good', look: 'suit', seed: .77, tone: 'p' },
  pappu: { name: 'Pappu', role: 'Seth Mithu’s man', look: 'jacket', seed: .35, tone: 'o' },
  captain: { name: 'Captain Shani', role: 'captain of a team with no shoes', look: 'polo', seed: .61, tone: 'p' },
  pehlwan: { name: 'Gogi Pehlwan', role: 'wrestler, hungry', look: 'uncle1', seed: .12, tone: 'o' },
  munna: { name: 'Munna', role: 'lost, but calm about it', look: 'boy1', seed: .3, tone: 'k' },
  abbu: { name: 'Munna’s father', role: 'not calm about it', look: 'sk2', seed: .47, tone: 'o' },
  sana: { name: 'Sana', role: 'her phone was in her hand a minute ago', look: 'g1', seed: .58, tone: 'a' },
  thief: { name: 'The phone thief', role: 'out of breath', look: 'jacket', seed: .09, tone: 'o' },
  bilal: { name: 'Bila Rider', role: 'sells bikes, borrows money', look: 'c2', seed: .72, tone: 'p' },
  ayesha: { name: 'Ayesha', role: 'photographer with a broken camera', look: 'g3', seed: .29, tone: 'a' },
  tariq: { name: 'Tariq Bhai', role: 'runs the night races', look: 'c4', seed: .83, tone: 'p' },
} satisfies Record<string, Cast>;
export type Who = keyof typeof CAST;
/** one line of theirs and what you answer; `ask` turns it into a question where only the first answer is right */
export interface Bit { t: string; a: string; ask?: string[] }
export type Step = { text: string } & (
  | { k: 'talk'; who: Who; at?: [number, number]; exact?: boolean; say: Bit[]; take?: string[]; clue?: string; fork?: [string, string] }
  | { k: 'bring'; ids: string[] }
  | { k: 'grab'; n: number; r: number; time: number; c: [number, number] }
  | { k: 'race'; car: string; paint: number; via: [number, number][]; pace: number }
  | { k: 'photo'; of: string[] }
  | { k: 'chase'; who: Who; far: number }
  | { k: 'escort'; who: Who; to: [number, number] }
  | { k: 'cricket'; target: number; balls: number }
  | { k: 'finale' });
export interface Quest { id: string; name: string; ur: string; at: [number, number]; exact?: boolean; blurb: string; cash: number; fame: number; again?: boolean; steps: Step[] }
const PARK: [number, number] = [-3366.6, -7414.5];
export const STORY: Quest[] = [
  { id: 's1', name: 'A Letter from Dada', ur: 'دادا کا خط', at: PARK, exact: true, blurb: 'An old man by the Minar has been waiting for your train.', cash: 1000, fame: 10, steps: [
    { k: 'talk', who: 'bashir', text: 'Talk to the old man by the Minar', say: [
      { t: 'Stop! That nose. You are Sadiq’s grandchild!', a: 'You knew my Dada?' },
      { t: 'Knew him? His chai stall stood right here. The queue reached Badshahi Mosque.', a: 'Nobody told me that' },
      { t: 'Before he died he tore his recipe into four pieces and gave them to four friends.', a: 'Why would he do that?' },
      { t: 'So that nobody could sell it. Find the four pieces, and his stall is yours.', a: 'I will find them' }] }] },
  { id: 's2', name: 'The Cook’s Price', ur: 'باورچی کی شرط', at: [-3185, -6900], blurb: 'Ustad Karim of Food Street has the first piece. He never gives anything for free.', cash: 1500, fame: 15, steps: [
    { k: 'talk', who: 'karim', text: 'Find Ustad Karim at Food Street', say: [
      { t: 'Sadiq’s recipe? First show me that you know good food.', a: 'Test me' },
      { t: 'Bring me hot jalebi and one litre of milk. Do not ask why.', a: 'Jalebi and milk. Done' }] },
    { k: 'bring', ids: ['jalebi', 'milk'], text: 'Buy jalebi from a sweet shop and milk from a grocery' },
    { k: 'talk', who: 'karim', text: 'Take the jalebi and milk to Ustad Karim', take: ['jalebi', 'milk'], clue: 'First the water. Let it get angry.', say: [
      { t: 'You dip the jalebi in the milk. Now you are from Lahore.', a: 'That is amazing' },
      { t: 'Here is the first piece. Next, find Ustad Nazir at Delhi Gate. He lives for kites.', a: 'Shukriya, Ustad ji' }] }] },
  { id: 's3', name: 'Six Kites', ur: 'چھ پتنگیں', at: [-1752, -6322], blurb: 'The kite maker of Delhi Gate lost his kites to the wind, and the second piece is with him.', cash: 2000, fame: 20, steps: [
    { k: 'talk', who: 'nazir', text: 'Find Ustad Nazir at Delhi Gate', say: [
      { t: 'The wind took six of my kites! My knees cannot run any more. Yours can.', a: 'Where did they fall?' },
      { t: 'In the lanes around here. Hurry, before the boys find them!', a: 'I am already running' }] },
    { k: 'grab', n: 6, r: 95, time: 170, c: [-1752, -6322], text: 'Catch the six kites in the lanes' },
    { k: 'talk', who: 'nazir', text: 'Bring the kites back to Ustad Nazir', clue: 'Then the leaf. Two spoons, and one for the pot.', say: [
      { t: 'All six! Your Dada also ran like that, mostly from your Dadi.', a: 'She threw things too?' },
      { t: 'Here is the second piece. Bano Apa has the third, in Urdu Bazaar.', a: 'On my way' }] }] },
  { id: 's4', name: 'Bano Apa’s Album', ur: 'بانو آپا کا البم', at: [-3380, -5520], blurb: 'The bookseller of Urdu Bazaar trades memories. She has the third piece.', cash: 2000, fame: 20, steps: [
    { k: 'talk', who: 'bano', text: 'Find Bano Apa in Urdu Bazaar', say: [
      { t: 'I have sold books for fifty years. My eyes are tired and I miss the city.', a: 'What can I do?' },
      { t: 'Bring me two photographs. The museum, and Data Darbar. As they look today.', a: 'Say cheese, Lahore' }] },
    { k: 'photo', of: ['museum', 'data'], text: 'Photograph the museum and Data Darbar' },
    { k: 'talk', who: 'bano', text: 'Show the photographs to Bano Apa', clue: 'Milk only after the leaf has given up its colour.', say: [
      { t: 'Look at that. Your Dada proposed to your Dadi on those steps. She said no, twice.', a: 'And the third time?' },
      { t: 'The third time he brought chai. Here, the third piece. Billu has the last one, at the railway station.', a: 'Thank you, Apa' }] }] },
  { id: 's5', name: 'Billu’s Bet', ur: 'بلو کی شرط', at: [-930, -5620], blurb: 'Billu at the railway station will only hand over the last piece to a faster driver.', cash: 3000, fame: 25, steps: [
    { k: 'talk', who: 'billu', text: 'Find Billu outside the railway station', say: [
      { t: 'The last piece? I won it from my father, and he won it in a race.', a: 'Then let us race' },
      { t: 'Take my rickshaw. Go through every gate before the time runs out. And do not scratch her!', a: 'Give me the keys' }] },
    { k: 'race', car: 'rickshaw', paint: 0x1f8a4c, via: [[-1500, -5450], [-2100, -5350], [-2487, -5222]], pace: 8.2, text: 'Drive Billu’s rickshaw through the gates' },
    { k: 'talk', who: 'billu', at: [-2487, -5222], text: 'Collect your prize from Billu', clue: 'One cardamom, and patience. Let it rise three times.', say: [
      { t: 'How did you do that? She has never gone so fast. Even downhill.', a: 'It is in the blood' },
      { t: 'Fine, here is the last piece. But be careful. Seth Mithu has been asking about it.', a: 'Who is Seth Mithu?' },
      { t: 'He owns forty tea shops. And his chai tastes like wet cardboard.', a: 'I will watch out' }] }] },
  { id: 's6', name: 'Stop, Thief!', ur: 'چور چور!', at: [-1902, -6184], blurb: 'All that is missing is the spice from Akbari Mandi. Somebody else is after the recipe too.', cash: 3000, fame: 30, steps: [
    { k: 'talk', who: 'bashir', at: [-1902, -6184], text: 'Meet Chacha Bashir at Akbari Mandi', say: [
      { t: 'All four pieces! Let me see them. Hold them up to the light.', a: 'Here they are' },
      { t: 'Hey! That boy took them! Run after him, my knees are from 1950!', a: 'Come back here!' }] },
    { k: 'chase', who: 'pappu', far: 420, text: 'Catch the thief' },
    { k: 'talk', who: 'pappu', text: 'Talk to the thief', say: [
      { t: 'Okay, okay! Take it! Seth Mithu paid me only two hundred rupees!', a: 'You sold my Dada for 200?' },
      { t: 'He wants to meet you at the old stall. Please do not tell my mother.', a: 'I am telling your mother' }] }] },
  { id: 's7', name: 'Dada Jaan’s Chai', ur: 'دادا جان کی چائے', at: PARK, exact: true, blurb: 'The recipe is whole. Everybody is waiting by the Minar, including Seth Mithu.', cash: 5000, fame: 80, steps: [
    { k: 'talk', who: 'mithu', at: PARK, exact: true, text: 'Face Seth Mithu by the Minar', fork: ['Keep your money. It is not for sale', 'Three lakh? Take it'], say: [
      { t: 'So you are Sadiq’s grandchild. I will give you three lakh rupees for that recipe.', a: 'Three lakh?' },
      { t: 'Think about it. Nobody remembers an old chai stall.', a: '' }] },
    { k: 'talk', who: 'bashir', at: [-3362.6, -7412], exact: true, text: 'Make Dada’s chai with Chacha Bashir', say: [
      { t: 'The stove is hot. What goes in first?', a: 'Water. Let it get angry', ask: ['Milk', 'A tea bag'] },
      { t: 'And now?', a: 'The leaf. Two spoons, one for the pot', ask: ['Sugar, a lot of it', 'Ketchup'] },
      { t: 'When does the milk go in?', a: 'After the leaf has given up its colour', ask: ['Before everything', 'Never. Black tea only'] },
      { t: 'And the last secret?', a: 'One cardamom. Let it rise three times', ask: ['A photo for Instagram', 'Ice'] },
      { t: 'That smell. I am twenty years old again. Call everybody!', a: 'Chai is ready!' }] },
    { k: 'finale', text: 'Chai for everybody' }] },
];
export const SIDE: Quest[] = [
  { id: 'cricket', name: 'Gali Cricket', ur: 'گلی کرکٹ', at: [-3215, -7300], blurb: 'Two overs with a tape ball, a crate for a wicket, and a captain who shouts.', cash: 1500, fame: 15, again: true, steps: [
    { k: 'talk', who: 'captain', text: 'Talk to Captain Shani', say: [{ t: 'We need one more batsman. Ours went home, his mother called him.', a: 'Give me the bat' }, { t: 'Twenty four runs in two overs. Hit the ball exactly when it reaches you!', a: 'Watch this' }] },
    { k: 'cricket', target: 24, balls: 12, text: 'Score 24 runs in two overs' }] },
  { id: 'rally', name: 'Mall Road Rally', ur: 'مال روڈ ریلی', at: [-3400, -4790], blurb: 'A motorbike, five gates, and the grandest road in the city.', cash: 2500, fame: 15, again: true, steps: [
    { k: 'talk', who: 'bilal', text: 'Talk to Bila Rider', say: [{ t: 'From here to the Assembly. My cousin did it in no time. In a dream, but still.', a: 'Where is the bike?' }] },
    { k: 'race', car: 'ybr', paint: 0x1f3f9c, via: [[-3000, -4560], [-2540, -4310], [-2200, -4120], [-1880, -3960]], pace: 13, text: 'Ride through the gates to the Assembly' }] },
  { id: 'night', name: 'Boulevard Nights', ur: 'بولیوارڈ نائٹس', at: [-60, 1290], blurb: 'Tariq Bhai lends you a fast car. He will regret it.', cash: 4000, fame: 20, again: true, steps: [
    { k: 'talk', who: 'tariq', text: 'Talk to Tariq Bhai', say: [{ t: 'The boulevard is a river of cars, my friend. Can you swim?', a: 'Give me the keys' }] },
    { k: 'race', car: 'civic', paint: 0xb3151f, via: [[62, 1560], [451, 1826], [900, 2100]], pace: 12, text: 'Drive through the gates' }] },
  { id: 'thief', name: 'The Phone Snatcher', ur: 'موبائل چور', at: [62, 1640], blurb: 'Somebody in Liberty Market lost a phone, and the thief is still in sight.', cash: 2500, fame: 20, steps: [
    { k: 'talk', who: 'sana', text: 'Talk to Sana', say: [{ t: 'He took my phone! It has all my wedding pictures. Please, catch him!', a: 'Which way did he go?' }] },
    { k: 'chase', who: 'thief', far: 460, text: 'Catch the phone thief' },
    { k: 'talk', who: 'sana', text: 'Take the phone back to Sana', say: [{ t: 'You got it! And the screen was already broken, do not worry.', a: 'Keep it in your bag' }] }] },
  { id: 'pehlwan', name: 'The Pehlwan’s Breakfast', ur: 'پہلوان کا ناشتہ', at: [-2395, -5165], blurb: 'A wrestler in Gawalmandi cannot fight on an empty stomach.', cash: 2200, fame: 15, steps: [
    { k: 'talk', who: 'pehlwan', text: 'Talk to Gogi Pehlwan', say: [{ t: 'I have a fight today and I have eaten nothing. Only twelve parathas.', a: 'What do you need?' }, { t: 'Halwa puri, a sweet lassi, and bananas. For strength.', a: 'Coming, Pehlwan ji' }] },
    { k: 'bring', ids: ['halwapuri', 'lassi', 'banana'], text: 'Buy halwa puri, a lassi and bananas' },
    { k: 'talk', who: 'pehlwan', text: 'Feed Gogi Pehlwan', take: ['halwapuri', 'lassi', 'banana'], say: [{ t: 'Now I am ready. If anyone troubles you, say my name.', a: 'Good luck, Pehlwan ji' }] }] },
  { id: 'munna', name: 'Munna Is Lost', ur: 'منا گم ہو گیا', at: [-7479, 6250], blurb: 'A small boy outside Emporium Mall says his father is the one who is lost.', cash: 1800, fame: 20, steps: [
    { k: 'talk', who: 'munna', text: 'Talk to the little boy', say: [{ t: 'My father is lost. I told him to hold my hand.', a: 'Let us find him together' }] },
    { k: 'escort', who: 'munna', to: [-7300, 6400], text: 'Walk Munna to his father' },
    { k: 'talk', who: 'abbu', at: [-7300, 6400], text: 'Talk to Munna’s father', say: [{ t: 'Munna! I looked everywhere! God bless you, my friend.', a: 'He was looking for you too' }] }] },
  { id: 'wedding', name: 'The Broken Camera', ur: 'ٹوٹا کیمرہ', at: [-1990, -6445], blurb: 'A photographer has a deadline and a camera in two pieces.', cash: 3000, fame: 20, steps: [
    { k: 'talk', who: 'ayesha', text: 'Talk to Ayesha', say: [{ t: 'I dropped my camera and the magazine wants three pictures by tonight.', a: 'I have a phone' }, { t: 'Wazir Khan Mosque, the Fort, and Badshahi Mosque. Make them look beautiful.', a: 'They already do' }] },
    { k: 'photo', of: ['wazirkhan', 'fort', 'badshahi'], text: 'Photograph three sights of the old city' },
    { k: 'talk', who: 'ayesha', text: 'Show Ayesha the pictures', say: [{ t: 'These are better than mine. Do not tell anyone.', a: 'Your secret is safe' }] }] },
];
export const QUESTS = [...STORY, ...SIDE], questOf = (id: string) => QUESTS.find(q => q.id === id);
/** what people call you as your name gets around */
export const RANKS: [number, string, string][] = [[0, 'Just Off the Train', 'نیا بندہ'], [40, 'Known at the Dhaba', 'ڈھابے کا یار'], [100, 'Mohalla Famous', 'محلے کا ہیرو'], [190, 'Proper Lahori', 'پکا لاہوری'], [300, 'Shehzada of the Streets', 'شہزادہ'], [420, 'Lahore Ka Beta', 'لاہور کا بیٹا']];
export const rankOf = (f: number) => { let i = 0; while (i < RANKS.length - 1 && f >= RANKS[i + 1][0]) i++; return i; };
/** what your mother needs, right now */
export const ERRANDS: [string, string][] = [['milk', 'Son, get some milk. And come straight home!'], ['eggs', 'The eggs are finished. Did you eat them all?'], ['kinnow', 'Bring a dozen kinnow. Not the sour ones!'], ['naan', 'Guests are here! Bring naan, quickly!'], ['sugar', 'There is no sugar in this house. Bring some!']];
/** progress that goes into a save */
export interface Log { /** the quest you follow */ on: string | null; /** step reached in each */ at: Record<string, number>; /** finished, with the best result where there is one */ done: Record<string, number>; kites: string[]; fame: number; sold?: boolean; shots?: string[] }
export const FRESH = (): Log => ({ on: 's1', at: {}, done: {}, kites: [], fame: 0 });
