/** @type {import('tailwindcss').Config} */
export default {
    content: ['./views/**/*.ejs'],
    theme: {
        extend: {
            // Brand accent, injected from the project's primary color at
            // scaffold time. Used by the app-marketing landing
            // (bg-primary / text-primary); harmless for the SaaS landing,
            // which sticks to Tailwind's stock palette.
            colors: {
                primary: '{{PRIMARY_COLOR}}'
            }
        }
    },
    plugins: []
};
