export async function cutoutBackground(
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<Blob> {
  const { removeBackground } = await import("@imgly/background-removal");
  return await removeBackground(file, {
    progress: (_key, current, total) => {
      if (!onProgress || total === 0) return;
      onProgress(Math.min(1, current / total));
    },
  });
}
