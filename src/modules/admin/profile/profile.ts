import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least two characters.').max(60),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine(
      (value) => !value || (/^\+?[\d ().-]+$/.test(value) && value.replace(/\D/g, '').length >= 7),
      'Enter a valid phone number.',
    ),
  statusMessage: z.string().trim().max(80),
  bio: z.string().trim().max(250),
});

export type ProfileFields = z.infer<typeof profileSchema>;
export type AdminProfile = ProfileFields & { avatar: string | null };
export const emptyProfile = { phone: '', statusMessage: '', bio: '', avatar: null };

const savedProfile = profileSchema.extend({
  avatar: z
    .string()
    .max(300_000)
    .regex(/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/)
    .nullable(),
});
const storageKey = (email: string) => 'commerce-admin-profile:' + email.toLowerCase();

export function readProfile(email: string): AdminProfile | undefined {
  try {
    return savedProfile.parse(JSON.parse(localStorage.getItem(storageKey(email)) ?? 'null'));
  } catch {
    return undefined;
  }
}

export function writeProfile(email: string, profile: AdminProfile) {
  localStorage.setItem(storageKey(email), JSON.stringify(savedProfile.parse(profile)));
}

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export async function prepareAvatar(file: File): Promise<string> {
  if (!imageTypes.includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('This image could not be opened. Choose a different file.');
    }
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const context = canvas.getContext('2d');
    if (!context || !size) throw new Error('This image could not be prepared.');
    context.drawImage(
      image,
      (image.naturalWidth - size) / 2,
      (image.naturalHeight - size) / 2,
      size,
      size,
      0,
      0,
      320,
      320,
    );
    const result = canvas.toDataURL('image/webp', 0.85);
    if (!result.startsWith('data:image/webp;base64,'))
      throw new Error('This browser could not prepare the image.');
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
