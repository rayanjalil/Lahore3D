// Who is in your phone when the story begins, and what the game remembers about each of them.
import type { LookId } from '../actors/looks';
import type { Tone } from '../audio/voices';
/** somebody in your phone. `near` is how close you are, 0 to 100 */
export interface Friend { id: string; name: string; sex: 'm' | 'f'; look: LookId; seed: number; tone: Tone; near: number; kind: 'friend' | 'date' | 'host'; met: string; /** the last day they came out */ out?: number; /** lent you a car */ lent?: number; /** said not today */ no?: number; /** what they have told you about themselves */ knows?: string[]; /** where and when you agreed to meet, in days */ plan?: { t: number; where: 'pine' | 'party' }; dates?: number; missed?: boolean }
export interface Night { /** on the guest list for the night that began on this day */ list?: number; /** paid for */ paid?: number; /** already been at the door */ asked?: number }
export const contact = (id: string, name: string, sex: 'm' | 'f', look: LookId, seed: number, kind: Friend['kind'], met: string): Friend => ({ id, name, sex, look, seed, tone: sex === 'f' ? 'b' : 'p', near: kind === 'friend' ? 55 : 30, kind, met });
export const FIRST = (): Friend[] => [contact('hamza', 'Hamza', 'm', 'c1', .22, 'friend', 'From school'), contact('usman', 'Usman', 'm', 'c3', .71, 'friend', 'Lends his car, sometimes'), contact('zara', 'Zara', 'f', 'g1', .37, 'friend', 'Knows every café'), contact('mahnoor', 'Mahnoor', 'f', 'g2', .63, 'friend', 'From university')];
