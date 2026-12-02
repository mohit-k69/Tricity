import {ALL_SAMPLE_VEHICLES} from '../data/sampleVehicles.ts';
import type {VehicleListing} from '../types/vehicle';
import {buildSearchHaystack, normalizeSearchText} from './vehicleSearch.ts';

/**
 * Local, rule-based stand-in for the Rizz AI assistant.
 * It understands car names, cities, sectors, fuel, gearbox, body type and a
 * budget ("under 10 lakh") and answers from the sample listings.
 * Swap `generateRizzReply` for a Gemini call once the backend exists.
 */

export interface RizzReply {
  text: string;
  vehicles: VehicleListing[];
}

const MAX_RESULTS = 4;

const SYNONYMS: Record<string, string> = {
  automatic: 'auto',
  amt: 'auto',
  electric: 'ev',
  hatch: 'hatchback',
  chd: 'chandigarh',
  pkl: 'panchkula',
};

// Words that appear in listing text but say nothing useful in a question.
const IGNORED_WORDS = new Set(['car', 'cars']);

const GREETINGS = new Set(['hi', 'hello', 'hey', 'hii', 'namaste', 'yo']);

const BUDGET_PATTERN =
  /(?:under|below|less than|within|upto|up to|max|budget(?: of)?|around)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:l|lakh|lakhs|lac|lacs)?\b/i;

export function parseBudgetLakh(message: string): number | null {
  const match = message.match(BUDGET_PATTERN);
  if (!match) {
    return null;
  }
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function priceInLakh(vehicle: VehicleListing): number | null {
  const value = Number.parseFloat(vehicle.priceAmount.replace(/[^\d.]/g, ''));
  return Number.isFinite(value) ? value : null;
}

const vehicleWords = new Map<string, Set<string>>(
  ALL_SAMPLE_VEHICLES.map((vehicle) => [
    vehicle.id,
    new Set(buildSearchHaystack(vehicle).split(' ')),
  ]),
);

const VOCABULARY = new Set<string>(
  [...vehicleWords.values()].flatMap((words) => [...words]),
);

/** Maps a word from the question onto listing vocabulary, or null if unknown. */
function toKnownKeyword(rawWord: string): string | null {
  const word = SYNONYMS[rawWord] ?? rawWord;
  if (IGNORED_WORDS.has(word)) {
    return null;
  }
  if (VOCABULARY.has(word)) {
    return word;
  }
  // "suvs" -> "suv", "sedans" -> "sedan"
  if (word.length > 3 && word.endsWith('s') && VOCABULARY.has(word.slice(0, -1))) {
    return word.slice(0, -1);
  }
  return null;
}

/** Most booked first, then most searched, then everything else. */
function demandRank(vehicle: VehicleListing): number {
  switch (vehicle.demandTag) {
    case 'Most booked':
      return 0;
    case 'Most searched':
      return 1;
    default:
      return 2;
  }
}

const byPrice = (a: VehicleListing, b: VehicleListing) =>
  (priceInLakh(a) ?? Infinity) - (priceInLakh(b) ?? Infinity);

function formatResultsIntro(
  count: number,
  budget: number | null,
  wantsCheapest: boolean,
): string {
  const noun = count === 1 ? 'car' : 'cars';
  const budgetText = budget ? ` under ₹${budget} L` : '';
  if (count === 1) {
    return `I found 1 ${noun}${budgetText} that fits:`;
  }
  if (wantsCheapest) {
    return `I found ${count} ${noun}${budgetText}. Cheapest first:`;
  }
  const shown = Math.min(count, MAX_RESULTS);
  return count > shown
    ? `I found ${count} ${noun}${budgetText}. Here are the ${shown} most in demand:`
    : `I found ${count} ${noun}${budgetText}:`;
}

export function generateRizzReply(
  message: string,
  vehicles: readonly VehicleListing[] = ALL_SAMPLE_VEHICLES,
): RizzReply {
  const budget = parseBudgetLakh(message);
  const textWithoutBudget = message.replace(BUDGET_PATTERN, ' ');
  const words = normalizeSearchText(textWithoutBudget.replace(/[^\p{L}\p{N}\s]/gu, ' '))
    .split(' ')
    .filter(Boolean);

  if (words.length > 0 && words.every((word) => GREETINGS.has(word)) && !budget) {
    return {
      text: 'Hi! I can help you find a car in Chandigarh, Panchkula or Mohali. Tell me a budget, city, fuel type or body style.',
      vehicles: [],
    };
  }

  const keywords = [
    ...new Set(words.map(toKnownKeyword).filter((w): w is string => w !== null)),
  ];

  if (keywords.length === 0 && budget === null) {
    return {
      text: 'I can search cars by city, sector, budget, fuel or body type. Try "SUVs in Mohali", "automatic under 12 lakh" or "electric cars".',
      vehicles: [],
    };
  }

  const wantsCheapest = words.some((word) => word.startsWith('cheap'));

  const matches = vehicles
    .filter((vehicle) => {
      const wordsForVehicle =
        vehicleWords.get(vehicle.id) ??
        new Set(buildSearchHaystack(vehicle).split(' '));
      if (!keywords.every((keyword) => wordsForVehicle.has(keyword))) {
        return false;
      }
      if (budget !== null) {
        const price = priceInLakh(vehicle);
        return price !== null && price <= budget;
      }
      return true;
    })
    .sort((a, b) =>
      wantsCheapest ? byPrice(a, b) : demandRank(a) - demandRank(b) || byPrice(a, b),
    );

  if (matches.length === 0) {
    return {
      text: budget
        ? `I couldn't find a match under ₹${budget} L. Try a higher budget or a different city.`
        : "I couldn't find a car that matches all of that. Try fewer details, like just a city or fuel type.",
      vehicles: [],
    };
  }

  return {
    text: formatResultsIntro(matches.length, budget, wantsCheapest),
    vehicles: matches.slice(0, MAX_RESULTS),
  };
}
