/*
 * App routes. Keep in sync with RESERVED_PUBLIC_IDS
 * in the backend (auth.service.ts): a username can't
 * be one of these, since /<username> is a profile.
 */
const Routes = {
    LandingPage: "/",
    Login: "/login",
    /** Set a password from the "create account" email: /setup/<token> */
    Setup: "/setup",
    Chat: "/chat",
    Settings: "/settings",
    Validation: "/verify",
    NotFOund: "/404",
}

export default Routes;
