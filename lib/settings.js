import { getSettingsRaw } from './store.js';
import { DEFAULTS } from './mailtext.js';

export async function getSettings() {
  return { ...DEFAULTS, ...(await getSettingsRaw()) };
}
