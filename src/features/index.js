// Every feature of the mod, in menu order. A feature: { id, title?, actions?, boot?(tt,mod), ready?(tt,mod), mount? }.
// Features without mount add no panel.
import { recorderFeature } from './recorder.js';

export const FEATURES = [recorderFeature];
