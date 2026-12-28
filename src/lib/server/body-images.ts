import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export async function saveBodyImages(
  formData: FormData,
  targetDir: string,
  allowedExtensions: readonly string[],
) {
  const images = formData.getAll("bodyImage").filter(
    (entry): entry is File => entry instanceof File && entry.size > 0,
  );
  const names = new Set<string>();
  const files = images.map((image) => {
    const filename = path.basename(image.name);
    const extension = path.extname(filename).slice(1).toLowerCase();
    if (!allowedExtensions.includes(extension)) {
      throw new Error(`Unsupported image extension: .${extension}`);
    }
    if (names.has(filename)) {
      throw new Error(`Multiple images have the same filename: ${filename}`);
    }
    names.add(filename);
    return { image, filename };
  });

  const created: string[] = [];
  try {
    for (const { image, filename } of files) {
      const destination = path.join(targetDir, filename);
      await writeFile(destination, Buffer.from(await image.arrayBuffer()), { flag: "wx" });
      created.push(destination);
    }
  } catch (err) {
    await Promise.all(created.map((file) => unlink(file).catch(() => {})));
    throw err;
  }
}
