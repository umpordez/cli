import { pieceTexts } from '../pieces';

export default {
    common: {
        save: 'Guardar',
        saving: 'Guardando...',
        cancel: 'Cancelar',
        confirm: 'Confirmar',
        confirmTitle: 'Confirma',
        delete: 'Eliminar',
        edit: 'Editar',
        actions: 'Acciones',
        noResults: 'Nada coincide con esta búsqueda.',
        previousPage: 'Página anterior',
        nextPage: 'Página siguiente',
        theme: 'Tema',
        themes: {
            light: 'Claro',
            dark: 'Oscuro',
            system: 'Sistema'
        },
        notifications: 'Notificaciones',
        language: 'Idioma',
        close: 'Cerrar',
        broke: 'Esta página falló.',
        retry: 'Reintentar',
        loadFailed: 'No se pudo cargar.'
    },
    nav: {
        items: 'Elementos'
    },
    status: {
        todo: 'Por hacer',
        doing: 'En curso',
        done: 'Hecho'
    },
    items: {
        title: 'Elementos',
        new: 'Nuevo elemento',
        edit: 'Editar elemento',
        all: 'Todos',
        name: 'Nombre',
        status: 'Estado',
        dueOn: 'Fecha límite',
        notes: 'Notas',
        search: 'Buscar por nombre o notas...',
        empty: 'Todavía no hay nada. Crea el primero.',
        count: '{{count, number}} elementos',
        count_one: '{{count, number}} elemento',
        saved: 'Guardado',
        deleted: 'Eliminado',
        deleteTitle: 'Eliminar elemento',
        deleteBody: '¿Seguro que quieres eliminar "{{name}}"?'
    },
    errors: {
        invalid: 'Revisa los campos e inténtalo de nuevo.',
        notFound: 'Esto ya no existe.',
        forbidden: 'Acceso denegado.',
        internal: 'Algo salió mal. Inténtalo de nuevo.',
        network: 'Sin conexión con el servidor. ¿Está en marcha?'
    },
    ...pieceTexts('es')
};
