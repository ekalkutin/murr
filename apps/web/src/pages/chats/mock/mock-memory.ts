import {
  MAIN_MEMORY_FILE,
  memorySizeOf,
  type MemoryFileInfoDto,
  type MemoryLoadedDto,
  type SaveMemoryDto,
} from '@murr/contracts/daemon/chats';

const HOUR_MS = 3_600_000;

type StoredFile = { text: string; hash: string; updatedAt: string };
type Note = { agentId: string; file: string; text: string };

export class MockMemory {
  readonly #files = new Map<string, StoredFile>();
  #hashes = 0;
  #noteBeforeSave: Note | undefined;

  constructor(notes: Note[], noteBeforeSave?: Note) {
    notes.forEach((note, index) =>
      this.#write(note, new Date(Date.now() - (index * 9 + 1) * HOUR_MS)),
    );
    this.#noteBeforeSave = noteBeforeSave;
  }

  list(agentId: string): MemoryFileInfoDto[] {
    const prefix = `${agentId}/`;
    return [...this.#files]
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, { text, updatedAt }]) => ({
        file: path.slice(prefix.length),
        sizeBytes: memorySizeOf(text),
        updatedAt,
      }))
      .sort(
        (a, b) =>
          Number(b.file === MAIN_MEMORY_FILE) -
            Number(a.file === MAIN_MEMORY_FILE) || a.file.localeCompare(b.file),
      );
  }

  load(agentId: string, file: string): Omit<MemoryLoadedDto, 'commandId'> {
    const { text = '', hash = null } =
      this.#files.get(`${agentId}/${file}`) ?? {};
    return { text, hash };
  }

  /** `undefined` if the file is not what the user started from. */
  save({
    agentId,
    file,
    text,
    baseHash,
  }: SaveMemoryDto): string | null | undefined {
    if (this.#noteBeforeSave) this.#write(this.#noteBeforeSave, new Date());
    this.#noteBeforeSave = undefined;
    const current = this.load(agentId, file);
    if (current.text === text) return current.hash;
    if (current.hash !== baseHash) return undefined;
    this.#write({ agentId, file, text }, new Date());
    return this.load(agentId, file).hash;
  }

  #write({ agentId, file, text }: Note, at: Date): void {
    const path = `${agentId}/${file}`;
    if (!text) {
      this.#files.delete(path);
      return;
    }
    this.#files.set(path, {
      text,
      hash: String(++this.#hashes),
      updatedAt: at.toISOString(),
    });
  }
}
