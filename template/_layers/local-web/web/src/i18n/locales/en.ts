import { pieceTexts } from '../pieces';

export default {
    common: {
        save: 'Save',
        saving: 'Saving...',
        cancel: 'Cancel',
        confirm: 'Confirm',
        confirmTitle: 'Please confirm',
        delete: 'Delete',
        edit: 'Edit',
        actions: 'Actions',
        noResults: 'Nothing matches this search.',
        previousPage: 'Previous page',
        nextPage: 'Next page',
        theme: 'Theme',
        themes: {
            light: 'Light',
            dark: 'Dark',
            system: 'System'
        },
        notifications: 'Notifications',
        language: 'Language',
        close: 'Close',
        broke: 'This page broke.',
        retry: 'Try again',
        loadFailed: 'Could not load this.'
    },
    nav: {
        items: 'Items'
    },
    status: {
        todo: 'To do',
        doing: 'Doing',
        done: 'Done'
    },
    items: {
        title: 'Items',
        new: 'New item',
        edit: 'Edit item',
        all: 'All',
        name: 'Name',
        status: 'Status',
        dueOn: 'Due date',
        notes: 'Notes',
        search: 'Search by name or notes...',
        empty: 'Nothing here yet. Create the first one.',
        count: '{{count, number}} items',
        count_one: '{{count, number}} item',
        saved: 'Saved',
        deleted: 'Deleted',
        deleteTitle: 'Delete item',
        deleteBody: 'Are you sure you want to delete "{{name}}"?'
    },
    errors: {
        invalid: 'Check the fields and try again.',
        notFound: 'This no longer exists.',
        forbidden: 'Access denied.',
        internal: 'Something went wrong. Try again.',
        network: 'No connection to the server. Is it running?'
    },
    ...pieceTexts('en')
};
