export type AuthStackParamList = {
    AuthLanding: undefined;
    Login: undefined;
    Signup: undefined;
    ForgotPassword: undefined;
};

export type Start = 'work' | 'learn' | 'life' | 'other';

export type OnboardingStackParamList = {
    Welcome: undefined;
    Onboarding: undefined;
    FirstAction: { start: Start };
};

export type AppStackParamList = {
    MainTabs: undefined;
    AuthStack: undefined;
};

export type MainTabsParamList = {
    Home: undefined;
    Explore: undefined;
    Action: undefined;
    Library: undefined;
    Profile: undefined;
};
