(function () {
    var theme = localStorage.getItem('ui-theme') || '{{DEFAULT_THEME}}';
    if (theme === 'system') {
        theme = window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
    }
    document.documentElement.classList.add(theme);
})();
