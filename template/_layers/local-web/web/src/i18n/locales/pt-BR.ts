import { pieceTexts } from '../pieces';

export default {
    common: {
        save: 'Salvar',
        saving: 'Salvando...',
        cancel: 'Cancelar',
        confirm: 'Confirmar',
        confirmTitle: 'Confirme',
        delete: 'Excluir',
        edit: 'Editar',
        actions: 'Ações',
        noResults: 'Nada encontrado nesta busca.',
        previousPage: 'Página anterior',
        nextPage: 'Próxima página',
        theme: 'Tema',
        themes: {
            light: 'Claro',
            dark: 'Escuro',
            system: 'Sistema'
        },
        notifications: 'Notificações',
        language: 'Idioma',
        close: 'Fechar',
        broke: 'Essa página quebrou.',
        retry: 'Tentar de novo',
        loadFailed: 'Não foi possível carregar.'
    },
    nav: {
        items: 'Itens'
    },
    status: {
        todo: 'A fazer',
        doing: 'Fazendo',
        done: 'Feito'
    },
    items: {
        title: 'Itens',
        new: 'Novo item',
        edit: 'Editar item',
        all: 'Todos',
        name: 'Nome',
        status: 'Status',
        dueOn: 'Prazo',
        notes: 'Anotações',
        search: 'Buscar por nome ou anotações...',
        empty: 'Nada por aqui ainda. Crie o primeiro.',
        count: '{{count, number}} itens',
        count_one: '{{count, number}} item',
        saved: 'Salvo',
        deleted: 'Excluído',
        deleteTitle: 'Excluir item',
        deleteBody: 'Tem certeza que deseja excluir "{{name}}"?'
    },
    errors: {
        invalid: 'Confira os campos e tente de novo.',
        notFound: 'Isso não existe mais.',
        forbidden: 'Acesso negado.',
        internal: 'Algo deu errado. Tente de novo.',
        network: 'Sem conexão com o servidor. Ele está rodando?'
    },
    ...pieceTexts('pt-BR')
};
