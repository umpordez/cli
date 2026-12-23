export default {
    title: 'Seu app de IA',
    about: 'O app de IA que você já usa (Claude, ChatGPT, Cursor, Gemini e outros) pode trabalhar no seu {{PROJECT_NAME}} por MCP: ele lê o que está aqui e escreve de volta. Não apaga nada.',
    command: 'Um app que roda um comando',
    commandHint: 'A maioria. Cole isto nas configurações de MCP do app:',
    commandOnly: 'Ou, onde ele pede só o comando:',
    commandNeeds: 'Precisa do comando neste computador: "npm link", na pasta do app, cria ele.',
    address: 'Um app que conecta em um endereço',
    up: 'Ligado',
    down: 'Desligado',
    upHint: 'Está rodando. Passe este endereço para o app:',
    downHint: 'Deixe isto rodando em um terminal, e o endereço aparece aqui:',
    onlyHere: 'Só este computador chega lá. Para o ChatGPT ou o claude.ai no navegador, rode "{{PROJECT_SLUG}} tunnel" em um terminal.',
    can: 'O que ele pode fazer: {{count}} ferramentas',
    canHint: 'Cada uma é uma entrada de server/apps/mcp/tools.ts.',
    reads: 'Lê',
    changes: 'Altera',
    copy: 'Copiar',
    copied: 'Copiado',
    copyFailed: 'Não deu para copiar. Selecione o texto.',
    tools: {
        find_items: 'Procurar nos seus itens, por texto ou por status',
        add_item: 'Adicionar um item',
        change_item: 'Alterar um item: nome, status, notas ou prazo'
    }
};
