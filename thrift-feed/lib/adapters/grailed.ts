import type { Adapter } from '../types';

/**
 * TODO: grailed has no public API. Implementing this means calling the site's
 * unofficial web endpoints, which can break without notice, may violate its
 * terms, and is often blocked from datacenter IPs (including Vercel's).
 * Map results into the Listing shape (see ebay.ts) and fill in hydrate() if
 * search results lack descriptions.
 */
export const grailed: Adapter = {
  source: 'grailed',
  async search() {
    throw new Error('grailed adapter not implemented yet');
  },
};
