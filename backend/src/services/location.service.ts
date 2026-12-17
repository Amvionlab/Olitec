import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NotFoundError } from "../utils/errors.js";

/**
 * India Post pincode directory (data.gov.in, Government Open Data License - India), compacted by
 * scripts/build-pincodes.py into data/india-pincodes.json and loaded once on first use.
 */
interface PincodeData {
  states: string[];
  pincodes: Record<string, [number, string, string[]]>;
}

const dataFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../data/india-pincodes.json");
let loaded: Promise<PincodeData> | null = null;
const byState = new Map<string, string[]>();

function data(): Promise<PincodeData> {
  loaded ??= readFile(dataFile, "utf8").then((text) => {
    const parsed = JSON.parse(text) as PincodeData;
    for (const [pin, [stateIndex]] of Object.entries(parsed.pincodes)) {
      const state = parsed.states[stateIndex];
      if (!byState.has(state)) byState.set(state, []);
      byState.get(state)!.push(pin);
    }
    return parsed;
  });
  return loaded;
}

export interface PincodeInfo {
  pincode: string;
  state: string;
  /** District first (the usual "city"), then the localities its post offices serve. */
  cities: string[];
}

export const locationService = {
  async states(): Promise<string[]> {
    return (await data()).states;
  },

  /** Every pincode in a state, for the pincode dropdown. */
  async pincodes(state: string): Promise<string[]> {
    await data();
    return byState.get(state) ?? [];
  },

  async lookup(pincode: string): Promise<PincodeInfo> {
    const d = await data();
    const entry = d.pincodes[pincode];
    if (!entry) throw new NotFoundError("Pincode");
    const [stateIndex, district, places] = entry;
    return { pincode, state: d.states[stateIndex], cities: [district, ...places].filter(Boolean) };
  },

  /** True when the pincode belongs to the state and the city is one listed for it. */
  async isValidAddress(state: string, pincode: string, city: string): Promise<boolean> {
    const d = await data();
    const entry = d.pincodes[pincode];
    if (!entry || d.states[entry[0]] !== state) return false;
    const wanted = city.trim().toLowerCase();
    return [entry[1], ...entry[2]].some((c) => c.toLowerCase() === wanted);
  },
};
