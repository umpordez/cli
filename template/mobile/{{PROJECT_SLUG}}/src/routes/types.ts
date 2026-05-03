// Strongly-typed route parameter lists for React Navigation.
// Adding a screen? Add it here too — TypeScript will then verify
// `navigation.navigate()` calls and screen prop types across the app.

export type AuthStackParamList = {
    AuthLanding: undefined;
    Login: undefined;
    Signup: undefined;
    ForgotPassword: undefined;
};

export type AppStackParamList = {
    MainTabs: undefined;
    AuthStack: undefined;
};

export type MainTabsParamList = {
    Home: undefined;
    Profile: undefined;
};
