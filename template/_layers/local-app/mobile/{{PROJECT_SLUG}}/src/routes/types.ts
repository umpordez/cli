// Route parameter lists for React Navigation. Adding a screen? Add it
// here too, so TypeScript checks every `navigation.navigate()`.

export type TabsParamList = {
    Home: undefined;
    Settings: undefined;
};

export type AppStackParamList = {
    Tabs: undefined;
    // Screens that open on top of the tabs go here, e.g.:
    // ItemDetails: { id: number };
};
