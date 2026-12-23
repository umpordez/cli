export default {
    title: 'Tu app de IA',
    about: 'La app de IA que ya usas (Claude, ChatGPT, Cursor, Gemini y otras) puede trabajar en tu {{PROJECT_NAME}} por MCP: lee lo que hay aquí y escribe de vuelta. No borra nada.',
    command: 'Una app que ejecuta un comando',
    commandHint: 'La mayoría. Pega esto en la configuración de MCP de la app:',
    commandOnly: 'O, donde pide solo el comando:',
    commandNeeds: 'Necesita el comando en esta computadora: "npm link", en la carpeta de la app, lo crea.',
    address: 'Una app que se conecta a una dirección',
    up: 'Encendido',
    down: 'Apagado',
    upHint: 'Está corriendo. Dale esta dirección a la app:',
    downHint: 'Deja esto corriendo en una terminal, y la dirección aparece aquí:',
    onlyHere: 'Solo esta computadora llega ahí. Para ChatGPT o claude.ai en el navegador, ejecuta "{{PROJECT_SLUG}} tunnel" en una terminal.',
    can: 'Lo que puede hacer: {{count}} herramientas',
    canHint: 'Cada una es una entrada de server/apps/mcp/tools.ts.',
    reads: 'Lee',
    changes: 'Cambia',
    copy: 'Copiar',
    copied: 'Copiado',
    copyFailed: 'No se pudo copiar. Selecciona el texto.',
    tools: {
        find_items: 'Buscar en tus elementos, por texto o por estado',
        add_item: 'Agregar un elemento',
        change_item: 'Cambiar un elemento: nombre, estado, notas o fecha límite'
    }
};
