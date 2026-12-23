(function () {
    var STORAGE_KEY = 'ui-theme';
    var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

    function applyTheme() {
        var theme = localStorage.getItem(STORAGE_KEY) || '{{DEFAULT_THEME}}';
        var dark = theme === 'dark'
            || (theme === 'system' && systemDark.matches);
        var color = document.querySelector('meta[name="theme-color"]');

        document.documentElement.classList.toggle('dark', dark);
        color.content = dark ? color.dataset.dark : color.dataset.light;
        document.querySelectorAll('[data-theme-option]')
            .forEach(function (option) {
                option.setAttribute(
                    'aria-pressed',
                    String(option.dataset.themeOption === theme)
                );
            });
    }

    applyTheme();
    document.addEventListener('DOMContentLoaded', applyTheme);
    systemDark.addEventListener('change', applyTheme);
    window.addEventListener('storage', applyTheme);

    document.addEventListener('click', function (e) {
        var option = e.target.closest('[data-theme-option]');
        if (option) {
            localStorage.setItem(STORAGE_KEY, option.dataset.themeOption);
            applyTheme();
        }
    });
})();
