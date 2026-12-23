function closeMenus(clicked) {
    document.querySelectorAll('details[data-menu][open]')
        .forEach(function (menu) {
            if (
                !clicked
                || !menu.contains(clicked)
                || clicked.closest('a, button')
            ) {
                menu.open = false;
            }
        });
}

document.addEventListener('click', function (e) {
    closeMenus(e.target);
});

document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
        closeMenus();
    }
});
