import { z } from 'zod';

export const ConfigSchema = z.object({
  keywords: z.array(z.string().min(1)).min(1),
  maxPrice: z.number().positive().optional(),
  minPrice: z.number().nonnegative().optional(),
  currency: z.string().length(3).default('USD'),
  department: z.enum(['womens', 'mens']).optional(),
  sizes: z.array(z.string().min(1)).optional(),
  excludeWords: z.array(z.string().min(1)).optional(),
  sources: z.array(z.enum(['ebay', 'grailed', 'vinted', 'depop', 'mock'])).min(1),
  strictSizes: z.boolean().optional(),
});

export const SearchBody = z.object({
  name: z.string().min(1).max(100),
  config: ConfigSchema,
});
