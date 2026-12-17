// No panel: gives a copy installed from a zip file the mod's link, for the game's own "Kiểm bản mới" button.
import { logRecord } from '../core/env.js';
import { linkInstalledCopy } from '../core/link.js';

export const linkFeature = {
  id: 'link',
  async ready() {
    if (await linkInstalledCopy()) logRecord('Linked this copy to the mod\'s install link (shown after the next page load).');
  },
};
