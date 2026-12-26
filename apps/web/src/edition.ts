/**
 * There are two builds of this app. The desktop one talks to the local server and has everything. The web version,
 * `vite build --mode web`, makes store kits and keeps them in the browser. Where the two differ in what they do, `x.web.ts`
 * takes the place of `x.ts` in it, so neither holds what is only the other's. This is for words and links.
 */
export const isWeb = import.meta.env.MODE === 'web'
export const DESKTOP_APP = 'https://github.com/storelit/storelit#install'
