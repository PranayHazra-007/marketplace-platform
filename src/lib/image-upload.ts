export const imageUploadTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxBytes = 5 * 1024 * 1024;

export async function prepareImageUpload(file: File, maxEdge = 640) {
  if (!imageUploadTypes.includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.');
  if (file.size > maxBytes) throw new Error('The image must be 5 MB or smaller.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('This image could not be opened.');
    });
    const ratio = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not prepare the image.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/webp', 0.8);
    if (result.length > 600_000)
      throw new Error('Choose an image with less detail or a smaller file.');
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
