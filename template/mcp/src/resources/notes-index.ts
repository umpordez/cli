import type { Resource } from '../protocol/server.js';
import type { NoteStore } from '../services/notes.js';

export function notesIndex(notes: NoteStore): Resource {
    return {
        uri: 'notes://index',
        name: 'notes',
        about: 'Every note this server keeps: its id, title and size',
        mimeType: 'application/json',
        read: async () => JSON.stringify(await notes.list())
    };
}
