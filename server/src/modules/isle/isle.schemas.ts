import { z } from 'zod';

export const renameIsleBodySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(32, 'Name must be at most 32 characters'),
});

export type RenameIsleBody = z.infer<typeof renameIsleBodySchema>;
