import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { StorageProvider } from './index';

// Private local storage outside public directory
const STORAGE_DIR = process.env.WORKPULSE_STORAGE_DIR || path.join(process.cwd(), 'storage', 'resumes');

function privateFilePath(storageKey: string) {
  const parts = storageKey.split('/');
  if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\') || part.includes('\0') || path.basename(part) !== part)) throw new Error('Invalid private storage key.');
  const resolved = path.resolve(STORAGE_DIR, ...parts);
  const relative = path.relative(path.resolve(STORAGE_DIR), resolved);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Invalid private storage key.');
  return resolved;
}

async function ensureDirectoryExists() {
  try {
    await fs.access(STORAGE_DIR);
  } catch {
    await fs.mkdir(STORAGE_DIR, { recursive: true, mode: 0o700 });
  }
}

export const fileSystemStorageProvider: StorageProvider = {
  async upload(fileBuffer: Buffer, fileName: string, mimeType: string, namespace?: string) {
    await ensureDirectoryExists();
    const safeNamespace = namespace?.replace(/[^a-zA-Z0-9_-]/g, '') || '';
    const targetDirectory = safeNamespace ? path.join(STORAGE_DIR, safeNamespace) : STORAGE_DIR;
    await fs.mkdir(targetDirectory, { recursive: true, mode: 0o700 });
    const ext = path.extname(fileName) || '.pdf';
    const hash = crypto.randomBytes(16).toString('hex');
    const storageKey = `${Date.now()}-${hash}${ext}`;
    const filePath = path.join(targetDirectory, storageKey);

    await fs.writeFile(filePath, fileBuffer, { mode: 0o600 });
    return { storageKey: safeNamespace ? `${safeNamespace}/${storageKey}` : storageKey };
  },

  async get(storageKey: string) {
    await ensureDirectoryExists();
    // Prevent directory traversal attacks
    const parts = storageKey.split('/').filter(Boolean).map((part) => path.basename(part));
    const sanitizedKey = parts.at(-1) ?? '';
    const filePath = privateFilePath(storageKey);

    const buffer = await fs.readFile(filePath);
    let contentType = 'application/octet-stream';
    if (sanitizedKey.endsWith('.pdf')) contentType = 'application/pdf';
    else if (sanitizedKey.endsWith('.doc')) contentType = 'application/msword';
    else if (sanitizedKey.endsWith('.docx'))
      contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    else if (sanitizedKey.endsWith('.png')) contentType = 'image/png';
    else if (sanitizedKey.endsWith('.jpg') || sanitizedKey.endsWith('.jpeg')) contentType = 'image/jpeg';
    else if (sanitizedKey.endsWith('.webp')) contentType = 'image/webp';

    return { buffer, contentType };
  },

  async delete(storageKey: string) {
    await ensureDirectoryExists();
    const filePath = privateFilePath(storageKey);
    try {
      await fs.unlink(filePath);
    } catch {
      // Ignore if file already deleted
    }
  },
};
