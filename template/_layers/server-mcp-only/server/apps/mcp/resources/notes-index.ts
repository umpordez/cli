import type { NoteStore } from '#core/notes.js';
import type { Resource } from '../runtime/server.js';

export function notesIndex(notes: NoteStore): Resource {
    return {
        uri: 'notes://index',
        name: 'notes',
        about: 'Every note this server keeps: its id, title and size',
        mimeType: 'application/json',
        read: async () => JSON.stringify(await notes.list())
    };
}
