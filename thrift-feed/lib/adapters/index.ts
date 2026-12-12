import type { Adapter, Source } from '../types';
import { ebay } from './ebay';
import { grailed } from './grailed';
import { vinted } from './vinted';
import { depop } from './depop';

export const adapters: Record<Source, Adapter> = { ebay, grailed, vinted, depop };
